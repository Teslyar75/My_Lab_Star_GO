package auth

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/google/uuid"
)

var (
	ErrEmailExists  = errors.New("email already registered")
	ErrInvalidCreds = errors.New("invalid email or password")
	ErrUserNotFound = errors.New("user not found")
	ErrInvalidInput = errors.New("invalid input")
)

type UserInfo struct {
	ID           uuid.UUID  `json:"id"`
	ProfileID    uuid.UUID  `json:"profile_id"`
	Email        string     `json:"email"`
	Username     string     `json:"username"`
	AvatarURL    *string    `json:"avatar_url"`
	Bio          string     `json:"bio"`
	ActiveSkinID *uuid.UUID `json:"active_skin_id"`
	IsAdmin      bool       `json:"is_admin"`
	CreatedAt    time.Time  `json:"created_at"`
}

type AuthResponse struct {
	User   *UserInfo  `json:"user"`
	Tokens *TokenPair `json:"tokens"`
}

type Service struct {
	db  *db.DB
	jwt *JWTManager
	cfg *config.Config
}

func NewService(database *db.DB, jwtMgr *JWTManager, cfg *config.Config) *Service {
	return &Service{db: database, jwt: jwtMgr, cfg: cfg}
}

func (s *Service) JWT() *JWTManager { return s.jwt }

func (s *Service) IsAdmin(email string) bool {
	return s.cfg.IsAdminEmail(email)
}

func (s *Service) Register(ctx context.Context, email, password, username string) (*AuthResponse, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	username = strings.TrimSpace(username)
	if email == "" || !strings.Contains(email, "@") || len(password) < 6 {
		return nil, ErrInvalidInput
	}
	if username == "" {
		username = strings.Split(email, "@")[0]
	}

	hash, err := HashPassword(password)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}

	tx, err := s.db.BeginTx(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	userID := uuid.New()
	now := time.Now().UTC()
	_, err = tx.ExecContext(ctx, `
		INSERT INTO auth_users (id, email, password_hash, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?)
	`, userID, email, hash, now, now)
	if err != nil {
		if db.IsUniqueViolation(err) {
			return nil, ErrEmailExists
		}
		return nil, err
	}

	var defaultSkinID *uuid.UUID
	var sid uuid.UUID
	if err := tx.QueryRowContext(ctx, `SELECT id FROM skins WHERE name = 'Стандартный' AND is_preset = true LIMIT 1`).Scan(&sid); err == nil {
		defaultSkinID = &sid
	}

	profileID := uuid.New()
	var skinArg any
	if defaultSkinID != nil {
		skinArg = *defaultSkinID
	}
	_, err = tx.ExecContext(ctx, `
		INSERT INTO user_profiles (id, auth_user_id, username, active_skin_id, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)
	`, profileID, userID, username, skinArg, now, now)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	isAdmin := s.IsAdmin(email)
	tokens, err := s.jwt.GeneratePair(userID, profileID, email, isAdmin)
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		User: &UserInfo{
			ID:           userID,
			ProfileID:    profileID,
			Email:        email,
			Username:     username,
			ActiveSkinID: defaultSkinID,
			IsAdmin:      isAdmin,
			CreatedAt:    now,
		},
		Tokens: tokens,
	}, nil
}

func (s *Service) Login(ctx context.Context, email, password string) (*AuthResponse, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" || password == "" {
		return nil, ErrInvalidCreds
	}

	var u UserInfo
	var hash string
	var avatar sql.NullString
	var activeSkin uuid.NullUUID
	err := s.db.QueryRowContext(ctx, `
		SELECT au.id, up.id, au.email, au.password_hash, up.username, up.avatar_url, up.bio, up.active_skin_id, au.created_at
		FROM auth_users au
		JOIN user_profiles up ON up.auth_user_id = au.id
		WHERE au.email = ? AND au.is_active = true
	`, email).Scan(&u.ID, &u.ProfileID, &u.Email, &hash, &u.Username, &avatar, &u.Bio, &activeSkin, &u.CreatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrInvalidCreds
		}
		return nil, err
	}
	if avatar.Valid {
		u.AvatarURL = &avatar.String
	}
	if activeSkin.Valid {
		id := activeSkin.UUID
		u.ActiveSkinID = &id
	}

	if !VerifyPassword(hash, password) {
		return nil, ErrInvalidCreds
	}

	u.IsAdmin = s.IsAdmin(u.Email)
	tokens, err := s.jwt.GeneratePair(u.ID, u.ProfileID, u.Email, u.IsAdmin)
	if err != nil {
		return nil, err
	}
	return &AuthResponse{User: &u, Tokens: tokens}, nil
}

func (s *Service) Refresh(ctx context.Context, refreshToken string) (*TokenPair, error) {
	claims, err := s.jwt.Parse(refreshToken, TokenTypeRefresh)
	if err != nil {
		return nil, ErrInvalidToken
	}

	var email string
	var profileID uuid.UUID
	err = s.db.QueryRowContext(ctx, `
		SELECT au.email, up.id
		FROM auth_users au
		JOIN user_profiles up ON up.auth_user_id = au.id
		WHERE au.id = ? AND au.is_active = true
	`, claims.UserID).Scan(&email, &profileID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrInvalidToken
		}
		return nil, err
	}

	return s.jwt.GeneratePair(claims.UserID, profileID, email, s.IsAdmin(email))
}

func (s *Service) GetMe(ctx context.Context, userID uuid.UUID) (*UserInfo, error) {
	var u UserInfo
	var avatar sql.NullString
	var activeSkin uuid.NullUUID
	err := s.db.QueryRowContext(ctx, `
		SELECT au.id, up.id, au.email, up.username, up.avatar_url, up.bio, up.active_skin_id, au.created_at
		FROM auth_users au
		JOIN user_profiles up ON up.auth_user_id = au.id
		WHERE au.id = ? AND au.is_active = true
	`, userID).Scan(&u.ID, &u.ProfileID, &u.Email, &u.Username, &avatar, &u.Bio, &activeSkin, &u.CreatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, err
	}
	if avatar.Valid {
		u.AvatarURL = &avatar.String
	}
	if activeSkin.Valid {
		id := activeSkin.UUID
		u.ActiveSkinID = &id
	}
	u.IsAdmin = s.IsAdmin(u.Email)
	return &u, nil
}

func (s *Service) UpsertOAuthUser(ctx context.Context, provider, oauthID, email, username, avatarURL string) (*AuthResponse, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return nil, ErrInvalidInput
	}
	if strings.TrimSpace(username) == "" {
		username = strings.Split(email, "@")[0]
	}

	var u UserInfo
	var avatar sql.NullString
	var activeSkin uuid.NullUUID
	err := s.db.QueryRowContext(ctx, `
		SELECT au.id, up.id, au.email, up.username, up.avatar_url, up.bio, up.active_skin_id, au.created_at
		FROM auth_users au
		JOIN user_profiles up ON up.auth_user_id = au.id
		WHERE (au.oauth_provider = ? AND au.oauth_id = ?) OR au.email = ?
		LIMIT 1
	`, provider, oauthID, email).Scan(&u.ID, &u.ProfileID, &u.Email, &u.Username, &avatar, &u.Bio, &activeSkin, &u.CreatedAt)

	if errors.Is(err, sql.ErrNoRows) {
		tx, txErr := s.db.BeginTx(ctx)
		if txErr != nil {
			return nil, txErr
		}
		defer tx.Rollback()

		now := time.Now().UTC()
		u.ID = uuid.New()
		u.CreatedAt = now
		_, err = tx.ExecContext(ctx, `
			INSERT INTO auth_users (id, email, password_hash, oauth_provider, oauth_id, created_at, updated_at)
			VALUES (?, ?, '', ?, ?, ?, ?)
		`, u.ID, email, provider, oauthID, now, now)
		if err != nil {
			return nil, err
		}

		var defaultSkinID *uuid.UUID
		var sid uuid.UUID
		if err := tx.QueryRowContext(ctx, `SELECT id FROM skins WHERE name = 'Стандартный' AND is_preset = true LIMIT 1`).Scan(&sid); err == nil {
			defaultSkinID = &sid
		}

		var av *string
		if avatarURL != "" {
			av = &avatarURL
		}
		var skinArg any
		if defaultSkinID != nil {
			skinArg = *defaultSkinID
		}
		u.ProfileID = uuid.New()
		_, err = tx.ExecContext(ctx, `
			INSERT INTO user_profiles (id, auth_user_id, username, avatar_url, active_skin_id, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?)
		`, u.ProfileID, u.ID, username, av, skinArg, now, now)
		if err != nil {
			return nil, err
		}
		if err := tx.Commit(); err != nil {
			return nil, err
		}
		u.Email = email
		u.Username = username
		u.AvatarURL = av
		u.ActiveSkinID = defaultSkinID
	} else if err != nil {
		return nil, err
	} else {
		if avatar.Valid {
			u.AvatarURL = &avatar.String
		}
		if activeSkin.Valid {
			id := activeSkin.UUID
			u.ActiveSkinID = &id
		}
	}

	u.IsAdmin = s.IsAdmin(u.Email)
	tokens, err := s.jwt.GeneratePair(u.ID, u.ProfileID, u.Email, u.IsAdmin)
	if err != nil {
		return nil, err
	}
	return &AuthResponse{User: &u, Tokens: tokens}, nil
}
