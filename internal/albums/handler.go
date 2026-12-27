package albums

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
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

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `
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
	err = h.pool.QueryRow(r.Context(), `
		SELECT id, title, artist, image_url, release_year, created_at
		FROM albums WHERE id = $1
	`, id).Scan(&a.ID, &a.Title, &a.Artist, &a.ImageURL, &a.ReleaseYear, &a.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "album not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to load album")
		return
	}

	rows, err := h.pool.Query(r.Context(), `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks WHERE album_id = $1
		ORDER BY created_at ASC
	`, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load album tracks")
		return
	}
	defer rows.Close()

	a.Tracks = make([]tracks.Track, 0)
	for rows.Next() {
		var t tracks.Track
		if err := rows.Scan(&t.ID, &t.Title, &t.Artist, &t.AlbumID, &t.Duration, &t.FileURL, &t.ImageURL, &t.Genre, &t.PlayCount, &t.JamendoID, &t.CreatedAt); err != nil {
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

	var a Album
	err := h.pool.QueryRow(r.Context(), `
		INSERT INTO albums (title, artist, image_url, release_year)
		VALUES ($1, $2, $3, $4)
		RETURNING id, title, artist, image_url, release_year, created_at
	`, strings.TrimSpace(req.Title), strings.TrimSpace(req.Artist), strings.TrimSpace(req.ImageURL), req.ReleaseYear).Scan(
		&a.ID, &a.Title, &a.Artist, &a.ImageURL, &a.ReleaseYear, &a.CreatedAt,
	)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to create album")
		return
	}
	writeJSON(w, http.StatusCreated, a)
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

	var a Album
	err = h.pool.QueryRow(r.Context(), `
		UPDATE albums
		SET title = COALESCE($2, title),
		    artist = COALESCE($3, artist),
		    image_url = COALESCE($4, image_url),
		    release_year = COALESCE($5, release_year)
		WHERE id = $1
		RETURNING id, title, artist, image_url, release_year, created_at
	`, id, req.Title, req.Artist, req.ImageURL, req.ReleaseYear).Scan(
		&a.ID, &a.Title, &a.Artist, &a.ImageURL, &a.ReleaseYear, &a.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "album not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to update album")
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
	tag, err := h.pool.Exec(r.Context(), `DELETE FROM albums WHERE id = $1`, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to delete album")
		return
	}
	if tag.RowsAffected() == 0 {
		writeErr(w, http.StatusNotFound, "album not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
