package playlists

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type Playlist struct {
	ID          uuid.UUID      `json:"id"`
	Name        string         `json:"name"`
	Description string         `json:"description"`
	ImageURL    string         `json:"image_url"`
	OwnerID     uuid.UUID      `json:"owner_id"`
	IsPublic    bool           `json:"is_public"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	Tracks      []tracks.Track `json:"tracks,omitempty"`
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

func scanPlaylists(rows *sql.Rows) ([]Playlist, error) {
	defer rows.Close()
	out := make([]Playlist, 0)
	for rows.Next() {
		var p Playlist
		if err := rows.Scan(&p.ID, &p.Name, &p.Description, &p.ImageURL, &p.OwnerID, &p.IsPublic, &p.CreatedAt, &p.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (h *Handler) ListPublic(w http.ResponseWriter, r *http.Request) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, name, description, image_url, owner_id, is_public, created_at, updated_at
		FROM playlists
		WHERE is_public = true
		ORDER BY created_at DESC
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to list playlists")
		return
	}
	items, err := scanPlaylists(rows)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to scan playlists")
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *Handler) ListMine(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, name, description, image_url, owner_id, is_public, created_at, updated_at
		FROM playlists
		WHERE owner_id = ?
		ORDER BY created_at DESC
	`, u.ProfileID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to list my playlists")
		return
	}
	items, err := scanPlaylists(rows)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to scan playlists")
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid playlist id")
		return
	}
	var p Playlist
	err = h.db.QueryRowContext(r.Context(), `
		SELECT id, name, description, image_url, owner_id, is_public, created_at, updated_at
		FROM playlists WHERE id = ?
	`, id).Scan(&p.ID, &p.Name, &p.Description, &p.ImageURL, &p.OwnerID, &p.IsPublic, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "playlist not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to load playlist")
		return
	}

	u := auth.CurrentUser(r.Context())
	if !p.IsPublic && (u == nil || (u.ProfileID != p.OwnerID && !u.IsAdmin)) {
		writeErr(w, http.StatusForbidden, "playlist is private")
		return
	}

	rows, err := h.db.QueryContext(r.Context(), `
		SELECT t.id, t.title, t.artist, t.album_id, t.duration, t.file_url, t.image_url, t.genre, t.play_count, t.jamendo_id, t.created_at
		FROM playlist_tracks pt
		JOIN tracks t ON t.id = pt.track_id
		WHERE pt.playlist_id = ?
		ORDER BY pt.position ASC, pt.added_at ASC
	`, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load playlist tracks")
		return
	}
	defer rows.Close()

	p.Tracks = make([]tracks.Track, 0)
	for rows.Next() {
		t, err := tracks.ScanTrack(rows)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to scan playlist track")
			return
		}
		p.Tracks = append(p.Tracks, t)
	}
	writeJSON(w, http.StatusOK, p)
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var req struct {
		Name        string `json:"name"`
		Description string `json:"description"`
		ImageURL    string `json:"image_url"`
		IsPublic    *bool  `json:"is_public"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json body")
		return
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		writeErr(w, http.StatusBadRequest, "name is required")
		return
	}
	isPublic := true
	if req.IsPublic != nil {
		isPublic = *req.IsPublic
	}

	id := uuid.New()
	now := time.Now().UTC()
	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO playlists (id, name, description, image_url, owner_id, is_public, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, id, name, strings.TrimSpace(req.Description), strings.TrimSpace(req.ImageURL), u.ProfileID, isPublic, now, now)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to create playlist")
		return
	}
	writeJSON(w, http.StatusCreated, Playlist{
		ID:          id,
		Name:        name,
		Description: strings.TrimSpace(req.Description),
		ImageURL:    strings.TrimSpace(req.ImageURL),
		OwnerID:     u.ProfileID,
		IsPublic:    isPublic,
		CreatedAt:   now,
		UpdatedAt:   now,
	})
}

func (h *Handler) Update(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid playlist id")
		return
	}
	var req struct {
		Name        *string `json:"name"`
		Description *string `json:"description"`
		ImageURL    *string `json:"image_url"`
		IsPublic    *bool   `json:"is_public"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json body")
		return
	}

	now := time.Now().UTC()
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE playlists
		SET name = COALESCE(?, name),
		    description = COALESCE(?, description),
		    image_url = COALESCE(?, image_url),
		    is_public = COALESCE(?, is_public),
		    updated_at = ?
		WHERE id = ? AND (owner_id = ? OR ? = true)
	`, req.Name, req.Description, req.ImageURL, req.IsPublic, now, id, u.ProfileID, u.IsAdmin)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to update playlist")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeErr(w, http.StatusNotFound, "playlist not found or forbidden")
		return
	}
	var p Playlist
	if err := h.db.QueryRowContext(r.Context(), `
		SELECT id, name, description, image_url, owner_id, is_public, created_at, updated_at
		FROM playlists WHERE id = ?
	`, id).Scan(&p.ID, &p.Name, &p.Description, &p.ImageURL, &p.OwnerID, &p.IsPublic, &p.CreatedAt, &p.UpdatedAt); err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to reload playlist")
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid playlist id")
		return
	}
	res, err := h.db.ExecContext(r.Context(), `
		DELETE FROM playlists WHERE id = ? AND (owner_id = ? OR ? = true)
	`, id, u.ProfileID, u.IsAdmin)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to delete playlist")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeErr(w, http.StatusNotFound, "playlist not found or forbidden")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) AddTrack(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	playlistID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid playlist id")
		return
	}
	var req struct {
		TrackID uuid.UUID `json:"track_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.TrackID == uuid.Nil {
		writeErr(w, http.StatusBadRequest, "track_id is required")
		return
	}

	var ownerID uuid.UUID
	if err := h.db.QueryRowContext(r.Context(), `SELECT owner_id FROM playlists WHERE id = ?`, playlistID).Scan(&ownerID); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "playlist not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to verify playlist")
		return
	}
	if ownerID != u.ProfileID && !u.IsAdmin {
		writeErr(w, http.StatusForbidden, "not playlist owner")
		return
	}

	_, err = h.db.ExecContext(r.Context(), `
		INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at)
		VALUES (?, ?, ?, COALESCE((SELECT MAX(position) + 1 FROM playlist_tracks WHERE playlist_id = ?), 0), ?)
		ON CONFLICT (playlist_id, track_id) DO NOTHING
	`, uuid.New(), playlistID, req.TrackID, playlistID, time.Now().UTC())
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to add track to playlist")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"status": "added"})
}

func (h *Handler) RemoveTrack(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	playlistID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid playlist id")
		return
	}
	trackID, err := uuid.Parse(chi.URLParam(r, "track_id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid track_id")
		return
	}

	var ownerID uuid.UUID
	if err := h.db.QueryRowContext(r.Context(), `SELECT owner_id FROM playlists WHERE id = ?`, playlistID).Scan(&ownerID); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "playlist not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to verify playlist")
		return
	}
	if ownerID != u.ProfileID && !u.IsAdmin {
		writeErr(w, http.StatusForbidden, "not playlist owner")
		return
	}

	_, err = h.db.ExecContext(r.Context(), `
		DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?
	`, playlistID, trackID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to remove track")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
