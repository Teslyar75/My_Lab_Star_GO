package jamendo

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path"
	"strconv"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/storage"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/google/uuid"
)

const jamendoAPIBase = "https://api.jamendo.com/v3.0/tracks/"

type JamendoTrack struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	ArtistName string `json:"artist_name"`
	AlbumName  string `json:"album_name"`
	Duration   int    `json:"duration"`
	Audio      string `json:"audio"`
	Image      string `json:"image"`
	Genre      string `json:"genre"`
}

type Handler struct {
	db       *db.DB
	store    storage.Storage
	clientID string
	http     *http.Client
}

func NewHandler(database *db.DB, store storage.Storage, clientID string) *Handler {
	return &Handler{
		db:       database,
		store:    store,
		clientID: strings.TrimSpace(clientID),
		http:     &http.Client{Timeout: 12 * time.Second},
	}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func (h *Handler) fetchJamendo(ctx context.Context, params url.Values) ([]JamendoTrack, error) {
	if h.clientID == "" {
		return nil, fmt.Errorf("JAMENDO_CLIENT_ID is not configured")
	}
	params.Set("client_id", h.clientID)
	params.Set("format", "json")
	params.Set("audioformat", "mp32")

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, jamendoAPIBase+"?"+params.Encode(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := h.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("jamendo returned status %d", resp.StatusCode)
	}

	var payload struct {
		Results []struct {
			ID         string `json:"id"`
			Name       string `json:"name"`
			ArtistName string `json:"artist_name"`
			AlbumName  string `json:"album_name"`
			Duration   int    `json:"duration"`
			Audio      string `json:"audio"`
			Image      string `json:"image"`
		} `json:"results"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, err
	}

	out := make([]JamendoTrack, 0, len(payload.Results))
	for _, r := range payload.Results {
		if r.Audio == "" {
			continue
		}
		out = append(out, JamendoTrack{
			ID:         r.ID,
			Name:       r.Name,
			ArtistName: r.ArtistName,
			AlbumName:  r.AlbumName,
			Duration:   r.Duration,
			Audio:      r.Audio,
			Image:      r.Image,
		})
	}
	return out, nil
}

func (h *Handler) Search(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	tags := strings.TrimSpace(r.URL.Query().Get("tags"))
	limit := 15
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 && v <= 50 {
		limit = v
	}

	params := url.Values{}
	params.Set("limit", strconv.Itoa(limit))
	if q != "" {
		params.Set("namesearch", q)
	}
	if tags != "" {
		params.Set("fuzzytags", tags)
	}
	if q == "" && tags == "" {
		params.Set("order", "popularity_total")
	}

	items, err := h.fetchJamendo(r.Context(), params)
	if err != nil {
		writeErr(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *Handler) Import(w http.ResponseWriter, r *http.Request) {
	var req struct {
		JamendoID string `json:"jamendo_id"`
		Title     string `json:"title"`
		Artist    string `json:"artist"`
		Duration  int    `json:"duration"`
		AudioURL  string `json:"audio_url"`
		ImageURL  string `json:"image_url"`
		Genre     string `json:"genre"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json body")
		return
	}
	if strings.TrimSpace(req.Title) == "" || strings.TrimSpace(req.Artist) == "" || strings.TrimSpace(req.AudioURL) == "" {
		writeErr(w, http.StatusBadRequest, "title, artist, and audio_url are required")
		return
	}

	localImage := req.ImageURL
	if strings.HasPrefix(req.ImageURL, "http://") || strings.HasPrefix(req.ImageURL, "https://") {
		if imgReq, err := http.NewRequestWithContext(r.Context(), http.MethodGet, req.ImageURL, nil); err == nil {
			if imgResp, err := h.http.Do(imgReq); err == nil {
				if imgResp.StatusCode == http.StatusOK {
					if data, err := io.ReadAll(io.LimitReader(imgResp.Body, 5<<20)); err == nil && len(data) > 0 {
						if saved, err := h.store.Save(r.Context(), path.Join("cover-images", "jamendo_"+uuid.NewString()[:8]+".jpg"), data); err == nil {
							localImage = saved
						}
					}
				}
				imgResp.Body.Close()
			}
		}
	}

	var jid any
	var jidPtr *string
	if trimmed := strings.TrimSpace(req.JamendoID); trimmed != "" {
		jid = trimmed
		jidPtr = &trimmed
	}

	id := uuid.New()
	now := time.Now().UTC()
	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO tracks (id, title, artist, duration, file_url, image_url, genre, jamendo_id, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (jamendo_id) DO UPDATE
		SET title = EXCLUDED.title
	`, id, strings.TrimSpace(req.Title), strings.TrimSpace(req.Artist), req.Duration, strings.TrimSpace(req.AudioURL), localImage, strings.TrimSpace(req.Genre), jid, now)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to import jamendo track")
		return
	}

	if jidPtr != nil {
		if t, err := tracks.ScanTrack(h.db.QueryRowContext(r.Context(), `
			SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
			FROM tracks WHERE jamendo_id = ?
		`, *jidPtr)); err == nil {
			writeJSON(w, http.StatusCreated, t)
			return
		}
	}

	writeJSON(w, http.StatusCreated, tracks.Track{
		ID:        id,
		Title:     strings.TrimSpace(req.Title),
		Artist:    strings.TrimSpace(req.Artist),
		Duration:  req.Duration,
		FileURL:   strings.TrimSpace(req.AudioURL),
		ImageURL:  localImage,
		Genre:     strings.TrimSpace(req.Genre),
		JamendoID: jidPtr,
		CreatedAt: now,
	})
}

func (h *Handler) Discover(w http.ResponseWriter, r *http.Request) {
	limit := 10
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 && v <= 30 {
		limit = v
	}

	skinName := strings.TrimSpace(r.URL.Query().Get("skin"))
	var profileID *uuid.UUID
	if u := auth.CurrentUser(r.Context()); u != nil {
		id := u.ProfileID
		profileID = &id
		if skinName == "" {
			_ = h.db.QueryRowContext(r.Context(), `
				SELECT s.name FROM user_profiles up JOIN skins s ON s.id = up.active_skin_id WHERE up.id = ?
			`, u.ProfileID).Scan(&skinName)
		}
	}
	if skinName == "" {
		skinName = "Стандартный"
	}

	primaryTags, fallbackTags := TagsForSkin(skinName)

	shown := make(map[string]struct{})
	if profileID != nil {
		if rows, err := h.db.QueryContext(r.Context(), `
			SELECT jamendo_track_id FROM jamendo_shown
			WHERE user_id = ?
			ORDER BY shown_at DESC
			LIMIT 200
		`, *profileID); err == nil {
			for rows.Next() {
				var id string
				if rows.Scan(&id) == nil {
					shown[id] = struct{}{}
				}
			}
			rows.Close()
		}
	}

	params := url.Values{}
	params.Set("fuzzytags", primaryTags)
	params.Set("limit", strconv.Itoa(limit*3))
	params.Set("order", "popularity_week")

	candidates, err := h.fetchJamendo(r.Context(), params)
	if err != nil {
		writeErr(w, http.StatusServiceUnavailable, err.Error())
		return
	}

	selected := make([]JamendoTrack, 0, limit)
	for _, tr := range candidates {
		if _, seen := shown[tr.ID]; seen {
			continue
		}
		selected = append(selected, tr)
		if len(selected) >= limit {
			break
		}
	}

	if len(selected) < limit {
		fb := url.Values{}
		fb.Set("fuzzytags", fallbackTags)
		fb.Set("limit", strconv.Itoa(limit*2))
		if more, err := h.fetchJamendo(r.Context(), fb); err == nil {
			existing := make(map[string]struct{}, len(selected))
			for _, tr := range selected {
				existing[tr.ID] = struct{}{}
			}
			for _, tr := range more {
				if _, dup := existing[tr.ID]; dup {
					continue
				}
				selected = append(selected, tr)
				if len(selected) >= limit {
					break
				}
			}
		}
	}

	if profileID != nil && len(selected) > 0 {
		now := time.Now().UTC()
		for _, tr := range selected {
			_, _ = h.db.ExecContext(r.Context(), `
				INSERT INTO jamendo_shown (id, user_id, jamendo_track_id, shown_at) VALUES (?, ?, ?, ?)
			`, uuid.New(), *profileID, tr.ID, now)
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"skin":   skinName,
		"tags":   primaryTags,
		"tracks": selected,
	})
}
