package library

import (
	"encoding/json"
	"net/http"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/albums"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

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

func (h *Handler) ListLikes(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	rows, err := h.pool.Query(r.Context(), `
		SELECT t.id, t.title, t.artist, t.album_id, t.duration, t.file_url, t.image_url, t.genre, t.play_count, t.jamendo_id, t.created_at
		FROM liked_tracks lt
		JOIN tracks t ON t.id = lt.track_id
		WHERE lt.user_id = $1
		ORDER BY lt.created_at DESC
	`, u.ProfileID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load liked tracks")
		return
	}
	defer rows.Close()

	out := make([]tracks.Track, 0)
	for rows.Next() {
		var t tracks.Track
		if err := rows.Scan(&t.ID, &t.Title, &t.Artist, &t.AlbumID, &t.Duration, &t.FileURL, &t.ImageURL, &t.Genre, &t.PlayCount, &t.JamendoID, &t.CreatedAt); err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to scan liked track")
			return
		}
		out = append(out, t)
	}
	writeJSON(w, http.StatusOK, out)
}

func (h *Handler) LikeTrack(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	trackID, err := parseIDOrBody(r, "track_id")
	if err != nil {
		writeErr(w, http.StatusBadRequest, "valid track_id is required")
		return
	}
	_, err = h.pool.Exec(r.Context(), `
		INSERT INTO liked_tracks (user_id, track_id)
		VALUES ($1, $2)
		ON CONFLICT (user_id, track_id) DO NOTHING
	`, u.ProfileID, trackID)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to like track")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"liked": true, "track_id": trackID})
}

func (h *Handler) UnlikeTrack(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	trackID, err := parseIDOrBody(r, "track_id")
	if err != nil {
		writeErr(w, http.StatusBadRequest, "valid track_id is required")
		return
	}
	_, err = h.pool.Exec(r.Context(), `
		DELETE FROM liked_tracks WHERE user_id = $1 AND track_id = $2
	`, u.ProfileID, trackID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to unlike track")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) ListSavedAlbums(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	rows, err := h.pool.Query(r.Context(), `
		SELECT a.id, a.title, a.artist, a.image_url, a.release_year, a.created_at
		FROM saved_albums sa
		JOIN albums a ON a.id = sa.album_id
		WHERE sa.user_id = $1
		ORDER BY sa.created_at DESC
	`, u.ProfileID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load saved albums")
		return
	}
	defer rows.Close()

	out := make([]albums.Album, 0)
	for rows.Next() {
		var a albums.Album
		if err := rows.Scan(&a.ID, &a.Title, &a.Artist, &a.ImageURL, &a.ReleaseYear, &a.CreatedAt); err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to scan saved album")
			return
		}
		out = append(out, a)
	}
	writeJSON(w, http.StatusOK, out)
}

func (h *Handler) SaveAlbum(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	albumID, err := parseIDOrBody(r, "album_id")
	if err != nil {
		writeErr(w, http.StatusBadRequest, "valid album_id is required")
		return
	}
	_, err = h.pool.Exec(r.Context(), `
		INSERT INTO saved_albums (user_id, album_id)
		VALUES ($1, $2)
		ON CONFLICT (user_id, album_id) DO NOTHING
	`, u.ProfileID, albumID)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to save album")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"saved": true, "album_id": albumID})
}

func (h *Handler) UnsaveAlbum(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	albumID, err := parseIDOrBody(r, "album_id")
	if err != nil {
		writeErr(w, http.StatusBadRequest, "valid album_id is required")
		return
	}
	_, err = h.pool.Exec(r.Context(), `
		DELETE FROM saved_albums WHERE user_id = $1 AND album_id = $2
	`, u.ProfileID, albumID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to remove saved album")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func parseIDOrBody(r *http.Request, param string) (uuid.UUID, error) {
	if raw := chi.URLParam(r, param); raw != "" {
		return uuid.Parse(raw)
	}
	if raw := r.URL.Query().Get(param); raw != "" {
		return uuid.Parse(raw)
	}
	var m map[string]string
	if err := json.NewDecoder(r.Body).Decode(&m); err != nil {
		return uuid.Nil, err
	}
	return uuid.Parse(m[param])
}
