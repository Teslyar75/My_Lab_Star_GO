package users

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/google/uuid"
)

type Profile struct {
	ID           uuid.UUID  `json:"id"`
	AuthUserID   uuid.UUID  `json:"auth_user_id"`
	Email        string     `json:"email"`
	Username     string     `json:"username"`
	AvatarURL    *string    `json:"avatar_url"`
	Bio          string     `json:"bio"`
	ActiveSkinID *uuid.UUID `json:"active_skin_id"`
	IsAdmin      bool       `json:"is_admin"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

type Handler struct {
	db *db.DB
}

func NewHandler(database *db.DB) *Handler {
	return &Handler{db: database}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func (h *Handler) GetMe(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var p Profile
	var avatar sql.NullString
	var activeSkin uuid.NullUUID
	err := h.db.QueryRowContext(r.Context(), `
		SELECT up.id, up.auth_user_id, au.email, up.username, up.avatar_url, up.bio, up.active_skin_id, up.created_at, up.updated_at
		FROM user_profiles up
		JOIN auth_users au ON au.id = up.auth_user_id
		WHERE up.id = ?
	`, u.ProfileID).Scan(&p.ID, &p.AuthUserID, &p.Email, &p.Username, &avatar, &p.Bio, &activeSkin, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "profile not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to fetch profile")
		return
	}
	if avatar.Valid {
		p.AvatarURL = &avatar.String
	}
	if activeSkin.Valid {
		id := activeSkin.UUID
		p.ActiveSkinID = &id
	}
	p.IsAdmin = u.IsAdmin
	writeJSON(w, http.StatusOK, p)
}

func (h *Handler) UpdateMe(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req struct {
		Username  *string `json:"username"`
		AvatarURL *string `json:"avatar_url"`
		Bio       *string `json:"bio"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json body")
		return
	}
	if req.Username != nil {
		trimmed := strings.TrimSpace(*req.Username)
		if trimmed == "" || len(trimmed) > 100 {
			writeErr(w, http.StatusBadRequest, "username must be 1..100 characters")
			return
		}
		req.Username = &trimmed
	}

	now := time.Now().UTC()
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE user_profiles
		SET username = COALESCE(?, username),
		    avatar_url = COALESCE(?, avatar_url),
		    bio = COALESCE(?, bio),
		    updated_at = ?
		WHERE id = ?
	`, req.Username, req.AvatarURL, req.Bio, now, u.ProfileID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to update profile")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeErr(w, http.StatusNotFound, "profile not found")
		return
	}
	h.GetMe(w, r)
}
