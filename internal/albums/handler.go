package albums

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type Album struct {
	ID          uuid.UUID      `json:"id"`
	Title       string         `json:"title"`
	Artist      string         `json:"artist"`
	ImageURL    string         `json:"image_url"`
	ReleaseYear int            `json:"release_year"`
	CreatedAt   time.Time      `json:"created_at"`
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

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, title, artist, image_url, release_year, created_at
		FROM albums
		ORDER BY created_at DESC
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to list albums")
		return
	}
	defer rows.Close()

	out := make([]Album, 0)
	for rows.Next() {
		var a Album
		if err := rows.Scan(&a.ID, &a.Title, &a.Artist, &a.ImageURL, &a.ReleaseYear, &a.CreatedAt); err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to scan album")
			return
		}
		out = append(out, a)
	}
	writeJSON(w, http.StatusOK, out)
}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid album id")
		return
	}
	var a Album
	err = h.db.QueryRowContext(r.Context(), `
		SELECT id, title, artist, image_url, release_year, created_at
		FROM albums WHERE id = ?
	`, id).Scan(&a.ID, &a.Title, &a.Artist, &a.ImageURL, &a.ReleaseYear, &a.CreatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "album not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to load album")
		return
	}

	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks WHERE album_id = ?
		ORDER BY created_at ASC
	`, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load album tracks")
		return
	}
	defer rows.Close()

	a.Tracks = make([]tracks.Track, 0)
	for rows.Next() {
		t, err := tracks.ScanTrack(rows)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to scan album track")
			return
		}
		a.Tracks = append(a.Tracks, t)
	}
	writeJSON(w, http.StatusOK, a)
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Title       string `json:"title"`
		Artist      string `json:"artist"`
		ImageURL    string `json:"image_url"`
		ReleaseYear int    `json:"release_year"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json body")
		return
	}
	if strings.TrimSpace(req.Title) == "" || strings.TrimSpace(req.Artist) == "" {
		writeErr(w, http.StatusBadRequest, "title and artist are required")
		return
	}
	if req.ReleaseYear == 0 {
		req.ReleaseYear = time.Now().Year()
	}

	id := uuid.New()
	now := time.Now().UTC()
	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO albums (id, title, artist, image_url, release_year, created_at)
		VALUES (?, ?, ?, ?, ?, ?)
	`, id, strings.TrimSpace(req.Title), strings.TrimSpace(req.Artist), strings.TrimSpace(req.ImageURL), req.ReleaseYear, now)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to create album")
		return
	}
	writeJSON(w, http.StatusCreated, Album{
		ID:          id,
		Title:       strings.TrimSpace(req.Title),
		Artist:      strings.TrimSpace(req.Artist),
		ImageURL:    strings.TrimSpace(req.ImageURL),
		ReleaseYear: req.ReleaseYear,
		CreatedAt:   now,
	})
}

func (h *Handler) Update(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid album id")
		return
	}
	var req struct {
		Title       *string `json:"title"`
		Artist      *string `json:"artist"`
		ImageURL    *string `json:"image_url"`
		ReleaseYear *int    `json:"release_year"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json body")
		return
	}

	res, err := h.db.ExecContext(r.Context(), `
		UPDATE albums
		SET title = COALESCE(?, title),
		    artist = COALESCE(?, artist),
		    image_url = COALESCE(?, image_url),
		    release_year = COALESCE(?, release_year)
		WHERE id = ?
	`, req.Title, req.Artist, req.ImageURL, req.ReleaseYear, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to update album")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeErr(w, http.StatusNotFound, "album not found")
		return
	}
	var a Album
	if err := h.db.QueryRowContext(r.Context(), `
		SELECT id, title, artist, image_url, release_year, created_at FROM albums WHERE id = ?
	`, id).Scan(&a.ID, &a.Title, &a.Artist, &a.ImageURL, &a.ReleaseYear, &a.CreatedAt); err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to reload album")
		return
	}
	writeJSON(w, http.StatusOK, a)
}

func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid album id")
		return
	}
	res, err := h.db.ExecContext(r.Context(), `DELETE FROM albums WHERE id = ?`, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to delete album")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeErr(w, http.StatusNotFound, "album not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
