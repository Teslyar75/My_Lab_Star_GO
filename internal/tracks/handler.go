package tracks

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Track struct {
	ID        uuid.UUID  `json:"id"`
	Title     string     `json:"title"`
	Artist    string     `json:"artist"`
	AlbumID   *uuid.UUID `json:"album_id"`
	Duration  int        `json:"duration"`
	FileURL   string     `json:"file_url"`
	ImageURL  string     `json:"image_url"`
	Genre     string     `json:"genre"`
	PlayCount int        `json:"play_count"`
	JamendoID *string    `json:"jamendo_id,omitempty"`
	CreatedAt time.Time  `json:"created_at"`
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

func scanTrack(row pgx.Row) (Track, error) {
	var t Track
	err := row.Scan(&t.ID, &t.Title, &t.Artist, &t.AlbumID, &t.Duration, &t.FileURL, &t.ImageURL, &t.Genre, &t.PlayCount, &t.JamendoID, &t.CreatedAt)
	return t, err
}

func scanTracks(rows pgx.Rows) ([]Track, error) {
	defer rows.Close()
	out := make([]Track, 0)
	for rows.Next() {
		var t Track
		if err := rows.Scan(&t.ID, &t.Title, &t.Artist, &t.AlbumID, &t.Duration, &t.FileURL, &t.ImageURL, &t.Genre, &t.PlayCount, &t.JamendoID, &t.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func parseLimitOffset(r *http.Request, defLimit, maxLimit int) (int, int) {
	limit := defLimit
	offset := 0
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 {
		limit = v
	}
	if limit > maxLimit {
		limit = maxLimit
	}
	if v, err := strconv.Atoi(r.URL.Query().Get("offset")); err == nil && v >= 0 {
		offset = v
	}
	return limit, offset
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	limit, offset := parseLimitOffset(r, 50, 200)
	genre := strings.TrimSpace(r.URL.Query().Get("genre"))

	var (
		rows pgx.Rows
		err  error
	)
	if genre != "" {
		rows, err = h.pool.Query(r.Context(), `
			SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
			FROM tracks
			WHERE LOWER(genre) = LOWER($1)
			ORDER BY created_at DESC
			LIMIT $2 OFFSET $3
		`, genre, limit, offset)
	} else {
		rows, err = h.pool.Query(r.Context(), `
			SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
			FROM tracks
			ORDER BY created_at DESC
			LIMIT $1 OFFSET $2
		`, limit, offset)
	}
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to list tracks")
		return
	}
	items, err := scanTracks(rows)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to scan tracks")
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *Handler) Featured(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks
		ORDER BY RANDOM()
		LIMIT 6
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load featured tracks")
		return
	}
	items, err := scanTracks(rows)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to scan tracks")
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *Handler) MadeForYou(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks
		ORDER BY RANDOM()
		LIMIT 8
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load made-for-you tracks")
		return
	}
	items, err := scanTracks(rows)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to scan tracks")
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *Handler) Trending(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks
		ORDER BY play_count DESC, created_at DESC
		LIMIT 10
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load trending tracks")
		return
	}
	items, err := scanTracks(rows)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to scan tracks")
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *Handler) BrowseByGenre(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `
		SELECT COALESCE(NULLIF(TRIM(genre), ''), 'Other') AS g, COUNT(*)
		FROM tracks
		GROUP BY g
		ORDER BY COUNT(*) DESC, g ASC
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load genres")
		return
	}
	defer rows.Close()

	type genreCount struct {
		Genre string `json:"genre"`
		Count int    `json:"count"`
	}
	out := make([]genreCount, 0)
	for rows.Next() {
		var gc genreCount
		if err := rows.Scan(&gc.Genre, &gc.Count); err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to scan genres")
			return
		}
		out = append(out, gc)
	}
	writeJSON(w, http.StatusOK, out)
}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid track id")
		return
	}
	t, err := scanTrack(h.pool.QueryRow(r.Context(), `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks WHERE id = $1
	`, id))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "track not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to load track")
		return
	}
	writeJSON(w, http.StatusOK, t)
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Title    string     `json:"title"`
		Artist   string     `json:"artist"`
		AlbumID  *uuid.UUID `json:"album_id"`
		Duration int        `json:"duration"`
		FileURL  string     `json:"file_url"`
		ImageURL string     `json:"image_url"`
		Genre    string     `json:"genre"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json body")
		return
	}
	if strings.TrimSpace(req.Title) == "" || strings.TrimSpace(req.Artist) == "" || strings.TrimSpace(req.FileURL) == "" {
		writeErr(w, http.StatusBadRequest, "title, artist, and file_url are required")
		return
	}

	t, err := scanTrack(h.pool.QueryRow(r.Context(), `
		INSERT INTO tracks (title, artist, album_id, duration, file_url, image_url, genre)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
	`, strings.TrimSpace(req.Title), strings.TrimSpace(req.Artist), req.AlbumID, req.Duration, strings.TrimSpace(req.FileURL), strings.TrimSpace(req.ImageURL), strings.TrimSpace(req.Genre)))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to create track")
		return
	}
	writeJSON(w, http.StatusCreated, t)
}

func (h *Handler) Update(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid track id")
		return
	}
	var req struct {
		Title    *string    `json:"title"`
		Artist   *string    `json:"artist"`
		AlbumID  *uuid.UUID `json:"album_id"`
		Duration *int       `json:"duration"`
		FileURL  *string    `json:"file_url"`
		ImageURL *string    `json:"image_url"`
		Genre    *string    `json:"genre"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json body")
		return
	}

	t, err := scanTrack(h.pool.QueryRow(r.Context(), `
		UPDATE tracks
		SET title = COALESCE($2, title),
		    artist = COALESCE($3, artist),
		    album_id = COALESCE($4, album_id),
		    duration = COALESCE($5, duration),
		    file_url = COALESCE($6, file_url),
		    image_url = COALESCE($7, image_url),
		    genre = COALESCE($8, genre)
		WHERE id = $1
		RETURNING id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
	`, id, req.Title, req.Artist, req.AlbumID, req.Duration, req.FileURL, req.ImageURL, req.Genre))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "track not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to update track")
		return
	}
	writeJSON(w, http.StatusOK, t)
}

func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid track id")
		return
	}
	tag, err := h.pool.Exec(r.Context(), `DELETE FROM tracks WHERE id = $1`, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to delete track")
		return
	}
	if tag.RowsAffected() == 0 {
		writeErr(w, http.StatusNotFound, "track not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
