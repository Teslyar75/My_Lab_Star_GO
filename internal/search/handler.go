package search

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/albums"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
)

type ArtistResult struct {
	Name       string `json:"name"`
	TrackCount int    `json:"track_count"`
	ImageURL   string `json:"image_url"`
}

type SearchResponse struct {
	Query   string         `json:"query"`
	Tracks  []tracks.Track `json:"tracks"`
	Albums  []albums.Album `json:"albums"`
	Artists []ArtistResult `json:"artists"`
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

func (h *Handler) Search(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	res := SearchResponse{
		Query:   q,
		Tracks:  make([]tracks.Track, 0),
		Albums:  make([]albums.Album, 0),
		Artists: make([]ArtistResult, 0),
	}
	if q == "" {
		writeJSON(w, http.StatusOK, res)
		return
	}
	pattern := "%" + strings.ToLower(q) + "%"

	if rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks
		WHERE LOWER(title) LIKE ? OR LOWER(artist) LIKE ? OR LOWER(genre) LIKE ?
		ORDER BY play_count DESC, created_at DESC
		LIMIT 25
	`, pattern, pattern, pattern); err == nil {
		defer rows.Close()
		for rows.Next() {
			if t, err := tracks.ScanTrack(rows); err == nil {
				res.Tracks = append(res.Tracks, t)
			}
		}
	}

	if rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, title, artist, image_url, release_year, created_at
		FROM albums
		WHERE LOWER(title) LIKE ? OR LOWER(artist) LIKE ?
		ORDER BY created_at DESC
		LIMIT 15
	`, pattern, pattern); err == nil {
		defer rows.Close()
		for rows.Next() {
			var a albums.Album
			if rows.Scan(&a.ID, &a.Title, &a.Artist, &a.ImageURL, &a.ReleaseYear, &a.CreatedAt) == nil {
				res.Albums = append(res.Albums, a)
			}
		}
	}

	if rows, err := h.db.QueryContext(r.Context(), `
		SELECT artist, COUNT(*), COALESCE(MAX(image_url), '')
		FROM tracks
		WHERE LOWER(artist) LIKE ?
		GROUP BY artist
		ORDER BY COUNT(*) DESC, artist ASC
		LIMIT 15
	`, pattern); err == nil {
		defer rows.Close()
		for rows.Next() {
			var ar ArtistResult
			if rows.Scan(&ar.Name, &ar.TrackCount, &ar.ImageURL) == nil {
				res.Artists = append(res.Artists, ar)
			}
		}
	}

	writeJSON(w, http.StatusOK, res)
}
