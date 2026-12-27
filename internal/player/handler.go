package player

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/google/uuid"
)

type HistoryItem struct {
	ID       uuid.UUID    `json:"id"`
	PlayedAt time.Time    `json:"played_at"`
	Track    tracks.Track `json:"track"`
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

func (h *Handler) RecordPlay(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var req struct {
		TrackID uuid.UUID `json:"track_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.TrackID == uuid.Nil {
		writeErr(w, http.StatusBadRequest, "valid track_id is required")
		return
	}

	tx, err := h.db.BeginTx(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to record play")
		return
	}
	defer tx.Rollback()

	id := uuid.New()
	playedAt := time.Now().UTC()
	_, err = tx.ExecContext(r.Context(), `
		INSERT INTO listening_history (id, user_id, track_id, played_at)
		VALUES (?, ?, ?, ?)
	`, id, u.ProfileID, req.TrackID, playedAt)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid track_id")
		return
	}

	_, _ = tx.ExecContext(r.Context(), `UPDATE tracks SET play_count = play_count + 1 WHERE id = ?`, req.TrackID)
	if err := tx.Commit(); err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to commit play")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"id":        id,
		"track_id":  req.TrackID,
		"played_at": playedAt,
	})
}

func (h *Handler) History(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	limit := 30
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 && v <= 100 {
		limit = v
	}

	rows, err := h.db.QueryContext(r.Context(), `
		SELECT lh.id, lh.played_at,
		       t.id, t.title, t.artist, t.album_id, t.duration, t.file_url, t.image_url, t.genre, t.play_count, t.jamendo_id, t.created_at
		FROM listening_history lh
		JOIN tracks t ON t.id = lh.track_id
		WHERE lh.user_id = ?
		ORDER BY lh.played_at DESC
		LIMIT ?
	`, u.ProfileID, limit)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load listening history")
		return
	}
	defer rows.Close()

	out := make([]HistoryItem, 0)
	for rows.Next() {
		var item HistoryItem
		var albumID uuid.NullUUID
		var jamendoID sql.NullString
		if err := rows.Scan(
			&item.ID, &item.PlayedAt,
			&item.Track.ID, &item.Track.Title, &item.Track.Artist, &albumID,
			&item.Track.Duration, &item.Track.FileURL, &item.Track.ImageURL, &item.Track.Genre,
			&item.Track.PlayCount, &jamendoID, &item.Track.CreatedAt,
		); err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to scan history")
			return
		}
		if albumID.Valid {
			id := albumID.UUID
			item.Track.AlbumID = &id
		}
		if jamendoID.Valid {
			s := jamendoID.String
			item.Track.JamendoID = &s
		}
		out = append(out, item)
	}
	writeJSON(w, http.StatusOK, out)
}
