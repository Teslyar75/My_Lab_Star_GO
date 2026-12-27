package auth

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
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
	pool *pgxpool.Pool
	jwt  *JWTManager
	cfg  *config.Config
}

func NewService(pool *pgxpool.Pool, jwtMgr *JWTManager, cfg *config.Config) *Service {
	return &Service{pool: pool, jwt: jwtMgr, cfg: cfg}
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

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var userID uuid.UUID
	var createdAt time.Time
	err = tx.QueryRow(ctx, `
		INSERT INTO auth_users (email, password_hash)
		VALUES ($1, $2)
		RETURNING id, created_at
	`, email, hash).Scan(&userID, &createdAt)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrEmailExists
		}
		return nil, err
	}

	var defaultSkinID *uuid.UUID
	var sid uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT id FROM skins WHERE name = 'Стандартный' AND is_preset = true LIMIT 1`).Scan(&sid); err == nil {
		defaultSkinID = &sid
	}

	var profileID uuid.UUID
	err = tx.QueryRow(ctx, `
		INSERT INTO user_profiles (auth_user_id, username, active_skin_id)
		VALUES ($1, $2, $3)
		RETURNING id
	`, userID, username, defaultSkinID).Scan(&profileID)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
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
			CreatedAt:    createdAt,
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
	err := s.pool.QueryRow(ctx, `
		SELECT au.id, up.id, au.email, au.password_hash, up.username, up.avatar_url, up.bio, up.active_skin_id, au.created_at
		FROM auth_users au
		JOIN user_profiles up ON up.auth_user_id = au.id
		WHERE au.email = $1 AND au.is_active = true
	`, email).Scan(&u.ID, &u.ProfileID, &u.Email, &hash, &u.Username, &u.AvatarURL, &u.Bio, &u.ActiveSkinID, &u.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrInvalidCreds
		}
		return nil, err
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
	err = s.pool.QueryRow(ctx, `
		SELECT au.email, up.id
		FROM auth_users au
		JOIN user_profiles up ON up.auth_user_id = au.id
		WHERE au.id = $1 AND au.is_active = true
	`, claims.UserID).Scan(&email, &profileID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrInvalidToken
		}
		return nil, err
	}

	return s.jwt.GeneratePair(claims.UserID, profileID, email, s.IsAdmin(email))
}

func (s *Service) GetMe(ctx context.Context, userID uuid.UUID) (*UserInfo, error) {
	var u UserInfo
	err := s.pool.QueryRow(ctx, `
		SELECT au.id, up.id, au.email, up.username, up.avatar_url, up.bio, up.active_skin_id, au.created_at
		FROM auth_users au
		JOIN user_profiles up ON up.auth_user_id = au.id
		WHERE au.id = $1 AND au.is_active = true
	`, userID).Scan(&u.ID, &u.ProfileID, &u.Email, &u.Username, &u.AvatarURL, &u.Bio, &u.ActiveSkinID, &u.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, err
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
	err := s.pool.QueryRow(ctx, `
		SELECT au.id, up.id, au.email, up.username, up.avatar_url, up.bio, up.active_skin_id, au.created_at
		FROM auth_users au
		JOIN user_profiles up ON up.auth_user_id = au.id
		WHERE (au.oauth_provider = $1 AND au.oauth_id = $2) OR au.email = $3
		LIMIT 1
	`, provider, oauthID, email).Scan(&u.ID, &u.ProfileID, &u.Email, &u.Username, &u.AvatarURL, &u.Bio, &u.ActiveSkinID, &u.CreatedAt)

	if errors.Is(err, pgx.ErrNoRows) {
		tx, txErr := s.pool.Begin(ctx)
		if txErr != nil {
			return nil, txErr
		}
		defer tx.Rollback(ctx)

		err = tx.QueryRow(ctx, `
			INSERT INTO auth_users (email, password_hash, oauth_provider, oauth_id)
			VALUES ($1, '', $2, $3)
			RETURNING id, created_at
		`, email, provider, oauthID).Scan(&u.ID, &u.CreatedAt)
		if err != nil {
			return nil, err
		}

		var defaultSkinID *uuid.UUID
		var sid uuid.UUID
		if err := tx.QueryRow(ctx, `SELECT id FROM skins WHERE name = 'Стандартный' AND is_preset = true LIMIT 1`).Scan(&sid); err == nil {
			defaultSkinID = &sid
		}

		var av *string
		if avatarURL != "" {
			av = &avatarURL
		}
		err = tx.QueryRow(ctx, `
			INSERT INTO user_profiles (auth_user_id, username, avatar_url, active_skin_id)
			VALUES ($1, $2, $3, $4)
			RETURNING id
		`, u.ID, username, av, defaultSkinID).Scan(&u.ProfileID)
		if err != nil {
			return nil, err
		}
		if err := tx.Commit(ctx); err != nil {
			return nil, err
		}
		u.Email = email
		u.Username = username
		u.AvatarURL = av
		u.ActiveSkinID = defaultSkinID
	} else if err != nil {
		return nil, err
	}

	u.IsAdmin = s.IsAdmin(u.Email)
	tokens, err := s.jwt.GeneratePair(u.ID, u.ProfileID, u.Email, u.IsAdmin)
	if err != nil {
		return nil, err
	}
	return &AuthResponse{User: &u, Tokens: tokens}, nil
}
