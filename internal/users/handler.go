package users

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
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
	pool *pgxpool.Pool
}

func NewHandler(pool *pgxpool.Pool) *Handler {
	return &Handler{pool: pool}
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
	err := h.pool.QueryRow(r.Context(), `
		SELECT up.id, up.auth_user_id, au.email, up.username, up.avatar_url, up.bio, up.active_skin_id, up.created_at, up.updated_at
		FROM user_profiles up
		JOIN auth_users au ON au.id = up.auth_user_id
		WHERE up.id = $1
	`, u.ProfileID).Scan(&p.ID, &p.AuthUserID, &p.Email, &p.Username, &p.AvatarURL, &p.Bio, &p.ActiveSkinID, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "profile not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to fetch profile")
		return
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

	var p Profile
	err := h.pool.QueryRow(r.Context(), `
		UPDATE user_profiles
		SET username = COALESCE($2, username),
		    avatar_url = COALESCE($3, avatar_url),
		    bio = COALESCE($4, bio),
		    updated_at = now()
		WHERE id = $1
		RETURNING id, auth_user_id, username, avatar_url, bio, active_skin_id, created_at, updated_at
	`, u.ProfileID, req.Username, req.AvatarURL, req.Bio).Scan(
		&p.ID, &p.AuthUserID, &p.Username, &p.AvatarURL, &p.Bio, &p.ActiveSkinID, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "profile not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to update profile")
		return
	}
	p.Email = u.Email
	p.IsAdmin = u.IsAdmin
	writeJSON(w, http.StatusOK, p)
}
