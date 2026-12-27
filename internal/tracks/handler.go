package tracks

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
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

type scanner interface {
	Scan(dest ...any) error
}

// ScanTrack scans a standard Track column projection into a Track struct across SQLite & Postgres.
func ScanTrack(s scanner) (Track, error) {
	var t Track
	var albumID uuid.NullUUID
	var jamendoID sql.NullString
	err := s.Scan(&t.ID, &t.Title, &t.Artist, &albumID, &t.Duration, &t.FileURL, &t.ImageURL, &t.Genre, &t.PlayCount, &jamendoID, &t.CreatedAt)
	if err != nil {
		return t, err
	}
	if albumID.Valid {
		id := albumID.UUID
		t.AlbumID = &id
	}
	if jamendoID.Valid {
		s := jamendoID.String
		t.JamendoID = &s
	}
	return t, nil
}

func scanTracks(rows *sql.Rows) ([]Track, error) {
	defer rows.Close()
	out := make([]Track, 0)
	for rows.Next() {
		t, err := ScanTrack(rows)
		if err != nil {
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
		rows *sql.Rows
		err  error
	)
	if genre != "" {
		rows, err = h.db.QueryContext(r.Context(), `
			SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
			FROM tracks
			WHERE LOWER(genre) = LOWER(?)
			ORDER BY created_at DESC
			LIMIT ? OFFSET ?
		`, genre, limit, offset)
	} else {
		rows, err = h.db.QueryContext(r.Context(), `
			SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
			FROM tracks
			ORDER BY created_at DESC
			LIMIT ? OFFSET ?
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
	rows, err := h.db.QueryContext(r.Context(), `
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
	rows, err := h.db.QueryContext(r.Context(), `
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
	rows, err := h.db.QueryContext(r.Context(), `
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
	rows, err := h.db.QueryContext(r.Context(), `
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
	t, err := ScanTrack(h.db.QueryRowContext(r.Context(), `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks WHERE id = ?
	`, id))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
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

	id := uuid.New()
	now := time.Now().UTC()
	var albumArg any
	if req.AlbumID != nil {
		albumArg = *req.AlbumID
	}
	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO tracks (id, title, artist, album_id, duration, file_url, image_url, genre, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, strings.TrimSpace(req.Title), strings.TrimSpace(req.Artist), albumArg, req.Duration, strings.TrimSpace(req.FileURL), strings.TrimSpace(req.ImageURL), strings.TrimSpace(req.Genre), now)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to create track")
		return
	}
	writeJSON(w, http.StatusCreated, Track{
		ID:        id,
		Title:     strings.TrimSpace(req.Title),
		Artist:    strings.TrimSpace(req.Artist),
		AlbumID:   req.AlbumID,
		Duration:  req.Duration,
		FileURL:   strings.TrimSpace(req.FileURL),
		ImageURL:  strings.TrimSpace(req.ImageURL),
		Genre:     strings.TrimSpace(req.Genre),
		CreatedAt: now,
	})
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

	var albumArg any
	if req.AlbumID != nil {
		albumArg = *req.AlbumID
	}
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE tracks
		SET title = COALESCE(?, title),
		    artist = COALESCE(?, artist),
		    album_id = COALESCE(?, album_id),
		    duration = COALESCE(?, duration),
		    file_url = COALESCE(?, file_url),
		    image_url = COALESCE(?, image_url),
		    genre = COALESCE(?, genre)
		WHERE id = ?
	`, req.Title, req.Artist, albumArg, req.Duration, req.FileURL, req.ImageURL, req.Genre, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to update track")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeErr(w, http.StatusNotFound, "track not found")
		return
	}
	t, err := ScanTrack(h.db.QueryRowContext(r.Context(), `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks WHERE id = ?
	`, id))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to reload track")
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
	res, err := h.db.ExecContext(r.Context(), `DELETE FROM tracks WHERE id = ?`, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to delete track")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeErr(w, http.StatusNotFound, "track not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
