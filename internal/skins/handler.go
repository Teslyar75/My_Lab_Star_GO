package skins

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/media"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/storage"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

const StandardSkinName = "Стандартный"

var validSlots = map[string]bool{
	"home":    true,
	"search":  true,
	"library": true,
	"player":  true,
}

type Skin struct {
	ID              uuid.UUID         `json:"id"`
	Name            string            `json:"name"`
	Description     string            `json:"description"`
	BannerURL       string            `json:"banner_url"`
	BackgroundURL   string            `json:"background_url"`
	ThumbnailURL    *string           `json:"thumbnail_url"`
	ButtonStyle     string            `json:"button_style"`
	AccentColor     string            `json:"accent_color"`
	AccentSecondary string            `json:"accent_secondary"`
	AnimationType   string            `json:"animation_type"`
	IsPublic        bool              `json:"is_public"`
	IsPreset        bool              `json:"is_preset"`
	Banners         map[string]string `json:"banners"`
	CustomBanners   map[string]string `json:"custom_banners,omitempty"`
	OwnerID         *uuid.UUID        `json:"owner_id"`
	CreatedAt       time.Time         `json:"created_at"`
	UpdatedAt       time.Time         `json:"updated_at"`
}

type Handler struct {
	db    *db.DB
	store storage.Storage
}

func NewHandler(database *db.DB, store storage.Storage) *Handler {
	return &Handler{db: database, store: store}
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

func scanSkin(row scanner) (Skin, error) {
	var s Skin
	var thumb sql.NullString
	var bannersRaw string
	var ownerID uuid.NullUUID
	err := row.Scan(
		&s.ID, &s.Name, &s.Description, &s.BannerURL, &s.BackgroundURL, &thumb,
		&s.ButtonStyle, &s.AccentColor, &s.AccentSecondary, &s.AnimationType,
		&s.IsPublic, &s.IsPreset, &bannersRaw, &ownerID, &s.CreatedAt, &s.UpdatedAt,
	)
	if err != nil {
		return s, err
	}
	if thumb.Valid {
		v := thumb.String
		s.ThumbnailURL = &v
	}
	if ownerID.Valid {
		id := ownerID.UUID
		s.OwnerID = &id
	}
	s.Banners = make(map[string]string)
	if bannersRaw != "" {
		_ = json.Unmarshal([]byte(bannersRaw), &s.Banners)
	}
	return s, nil
}

func (h *Handler) applyUserOverrides(ctx context.Context, profileID *uuid.UUID, list []Skin) []Skin {
	if profileID == nil || len(list) == 0 {
		return list
	}
	placeholders := make([]string, len(list))
	args := make([]any, 0, len(list)+1)
	args = append(args, *profileID)
	for i := range list {
		placeholders[i] = "?"
		args = append(args, list[i].ID)
	}
	query := "SELECT skin_id, slot, url FROM user_skin_banners WHERE user_id = ? AND skin_id IN (" + strings.Join(placeholders, ",") + ")"
	rows, err := h.db.QueryContext(ctx, query, args...)
	if err != nil {
		return list
	}
	defer rows.Close()

	overrides := make(map[uuid.UUID]map[string]string)
	for rows.Next() {
		var sid uuid.UUID
		var slot, url string
		if rows.Scan(&sid, &slot, &url) == nil {
			if overrides[sid] == nil {
				overrides[sid] = make(map[string]string)
			}
			overrides[sid][slot] = url
		}
	}

	for i := range list {
		if ov, ok := overrides[list[i].ID]; ok {
			list[i].CustomBanners = ov
			for slot, url := range ov {
				list[i].Banners[slot] = url
			}
			if homeURL, ok := ov["home"]; ok {
				list[i].BannerURL = homeURL
			}
		}
	}
	return list
}

func currentProfileID(r *http.Request) *uuid.UUID {
	if u := auth.CurrentUser(r.Context()); u != nil {
		id := u.ProfileID
		return &id
	}
	return nil
}

func (h *Handler) ListPresets(w http.ResponseWriter, r *http.Request) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, name, description, banner_url, background_url, thumbnail_url,
		       button_style, accent_color, accent_secondary, animation_type,
		       is_public, is_preset, banners, owner_id, created_at, updated_at
		FROM skins
		WHERE is_preset = true
		ORDER BY CASE WHEN name = ? THEN 0 ELSE 1 END, created_at ASC, name ASC
	`, StandardSkinName)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load preset skins")
		return
	}
	defer rows.Close()

	out := make([]Skin, 0, 15)
	for rows.Next() {
		s, err := scanSkin(rows)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to scan preset skin")
			return
		}
		out = append(out, s)
	}
	out = h.applyUserOverrides(r.Context(), currentProfileID(r), out)
	writeJSON(w, http.StatusOK, out)
}

func (h *Handler) ListAll(w http.ResponseWriter, r *http.Request) {
	pid := currentProfileID(r)
	var (
		rows *sql.Rows
		err  error
	)
	if pid != nil {
		rows, err = h.db.QueryContext(r.Context(), `
			SELECT id, name, description, banner_url, background_url, thumbnail_url,
			       button_style, accent_color, accent_secondary, animation_type,
			       is_public, is_preset, banners, owner_id, created_at, updated_at
			FROM skins
			WHERE is_public = true OR owner_id = ?
			ORDER BY is_preset DESC, created_at DESC
		`, *pid)
	} else {
		rows, err = h.db.QueryContext(r.Context(), `
			SELECT id, name, description, banner_url, background_url, thumbnail_url,
			       button_style, accent_color, accent_secondary, animation_type,
			       is_public, is_preset, banners, owner_id, created_at, updated_at
			FROM skins
			WHERE is_public = true
			ORDER BY is_preset DESC, created_at DESC
		`)
	}
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to load skins")
		return
	}
	defer rows.Close()

	out := make([]Skin, 0)
	for rows.Next() {
		s, err := scanSkin(rows)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to scan skin")
			return
		}
		out = append(out, s)
	}
	out = h.applyUserOverrides(r.Context(), pid, out)
	writeJSON(w, http.StatusOK, out)
}

func (h *Handler) GetActive(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	var s Skin
	var err error
	if u != nil {
		s, err = scanSkin(h.db.QueryRowContext(r.Context(), `
			SELECT s.id, s.name, s.description, s.banner_url, s.background_url, s.thumbnail_url,
			       s.button_style, s.accent_color, s.accent_secondary, s.animation_type,
			       s.is_public, s.is_preset, s.banners, s.owner_id, s.created_at, s.updated_at
			FROM user_profiles up
			JOIN skins s ON s.id = up.active_skin_id
			WHERE up.id = ?
		`, u.ProfileID))
	}
	if u == nil || errors.Is(err, sql.ErrNoRows) {
		s, err = scanSkin(h.db.QueryRowContext(r.Context(), `
			SELECT id, name, description, banner_url, background_url, thumbnail_url,
			       button_style, accent_color, accent_secondary, animation_type,
			       is_public, is_preset, banners, owner_id, created_at, updated_at
			FROM skins
			WHERE name = ? AND is_preset = true
			LIMIT 1
		`, StandardSkinName))
	}
	if err != nil {
		writeErr(w, http.StatusNotFound, "active skin not found")
		return
	}
	list := h.applyUserOverrides(r.Context(), currentProfileID(r), []Skin{s})
	writeJSON(w, http.StatusOK, list[0])
}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid skin id")
		return
	}
	s, err := scanSkin(h.db.QueryRowContext(r.Context(), `
		SELECT id, name, description, banner_url, background_url, thumbnail_url,
		       button_style, accent_color, accent_secondary, animation_type,
		       is_public, is_preset, banners, owner_id, created_at, updated_at
		FROM skins WHERE id = ?
	`, id))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "skin not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to load skin")
		return
	}
	list := h.applyUserOverrides(r.Context(), currentProfileID(r), []Skin{s})
	writeJSON(w, http.StatusOK, list[0])
}

func (h *Handler) Activate(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid skin id")
		return
	}
	s, err := scanSkin(h.db.QueryRowContext(r.Context(), `
		SELECT id, name, description, banner_url, background_url, thumbnail_url,
		       button_style, accent_color, accent_secondary, animation_type,
		       is_public, is_preset, banners, owner_id, created_at, updated_at
		FROM skins WHERE id = ? AND (is_public = true OR owner_id = ?)
	`, id, u.ProfileID))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "skin not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to load skin")
		return
	}

	if _, err := h.db.ExecContext(r.Context(), `
		UPDATE user_profiles SET active_skin_id = ?, updated_at = ? WHERE id = ?
	`, s.ID, time.Now().UTC(), u.ProfileID); err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to activate skin")
		return
	}

	pid := u.ProfileID
	list := h.applyUserOverrides(r.Context(), &pid, []Skin{s})
	writeJSON(w, http.StatusOK, list[0])
}

func (h *Handler) GetBanners(w http.ResponseWriter, r *http.Request) {
	h.Get(w, r)
}

func (h *Handler) UploadBanner(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	skinID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid skin id")
		return
	}
	slot := strings.ToLower(chi.URLParam(r, "slot"))
	if !validSlots[slot] {
		writeErr(w, http.StatusBadRequest, "slot must be one of: home, search, library, player")
		return
	}

	s, err := scanSkin(h.db.QueryRowContext(r.Context(), `
		SELECT id, name, description, banner_url, background_url, thumbnail_url,
		       button_style, accent_color, accent_secondary, animation_type,
		       is_public, is_preset, banners, owner_id, created_at, updated_at
		FROM skins WHERE id = ?
	`, skinID))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "skin not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to load skin")
		return
	}
	if s.IsPreset && s.Name == StandardSkinName {
		writeErr(w, http.StatusForbidden, "banner editing is disabled for the 'Стандартный' skin")
		return
	}
	if !s.IsPreset && (s.OwnerID == nil || *s.OwnerID != u.ProfileID) && !u.IsAdmin {
		writeErr(w, http.StatusForbidden, "cannot edit another user's custom skin")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, media.MaxImageBytes+1<<20)
	if err := r.ParseMultipartForm(media.MaxImageBytes); err != nil {
		writeErr(w, http.StatusBadRequest, "image exceeds 10MB limit")
		return
	}
	file, _, err := r.FormFile("file")
	if err != nil {
		writeErr(w, http.StatusBadRequest, "missing multipart field 'file'")
		return
	}
	defer file.Close()

	raw, err := io.ReadAll(io.LimitReader(file, media.MaxImageBytes+1))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to read upload")
		return
	}
	webpData, err := media.ProcessBanner(raw)
	if err != nil {
		if errors.Is(err, media.ErrImageTooLarge) {
			writeErr(w, http.StatusRequestEntityTooLarge, err.Error())
			return
		}
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}

	relPath := path.Join("user_banners", u.ProfileID.String(), fmt.Sprintf("%s_%s_%s.webp", skinID.String(), slot, uuid.NewString()[:8]))
	bannerURL, err := h.store.Save(r.Context(), relPath, webpData)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to store banner")
		return
	}

	var oldURL string
	if err := h.db.QueryRowContext(r.Context(), `
		SELECT url FROM user_skin_banners WHERE user_id = ? AND skin_id = ? AND slot = ?
	`, u.ProfileID, skinID, slot).Scan(&oldURL); err == nil && oldURL != "" {
		_ = h.store.Delete(r.Context(), oldURL)
	}

	now := time.Now().UTC()
	_, err = h.db.ExecContext(r.Context(), `
		INSERT INTO user_skin_banners (id, user_id, skin_id, slot, url, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT (user_id, skin_id, slot) DO UPDATE
		SET url = EXCLUDED.url, updated_at = EXCLUDED.updated_at
	`, uuid.New(), u.ProfileID, skinID, slot, bannerURL, now)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to save banner override")
		return
	}

	pid := u.ProfileID
	list := h.applyUserOverrides(r.Context(), &pid, []Skin{s})
	writeJSON(w, http.StatusOK, list[0])
}

func (h *Handler) ResetBanner(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	skinID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid skin id")
		return
	}
	slot := strings.ToLower(chi.URLParam(r, "slot"))
	if !validSlots[slot] {
		writeErr(w, http.StatusBadRequest, "slot must be one of: home, search, library, player")
		return
	}

	var oldURL string
	if err := h.db.QueryRowContext(r.Context(), `
		SELECT url FROM user_skin_banners WHERE user_id = ? AND skin_id = ? AND slot = ?
	`, u.ProfileID, skinID, slot).Scan(&oldURL); err == nil && oldURL != "" {
		_ = h.store.Delete(r.Context(), oldURL)
	}
	_, _ = h.db.ExecContext(r.Context(), `
		DELETE FROM user_skin_banners WHERE user_id = ? AND skin_id = ? AND slot = ?
	`, u.ProfileID, skinID, slot)

	s, err := scanSkin(h.db.QueryRowContext(r.Context(), `
		SELECT id, name, description, banner_url, background_url, thumbnail_url,
		       button_style, accent_color, accent_secondary, animation_type,
		       is_public, is_preset, banners, owner_id, created_at, updated_at
		FROM skins WHERE id = ?
	`, skinID))
	if err != nil {
		writeErr(w, http.StatusNotFound, "skin not found")
		return
	}
	pid := u.ProfileID
	list := h.applyUserOverrides(r.Context(), &pid, []Skin{s})
	writeJSON(w, http.StatusOK, list[0])
}

func (h *Handler) CreateCustom(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4*media.MaxImageBytes+2<<20)
	if err := r.ParseMultipartForm(4 * media.MaxImageBytes); err != nil {
		writeErr(w, http.StatusBadRequest, "multipart form too large")
		return
	}

	name := strings.TrimSpace(r.FormValue("name"))
	if name == "" {
		name = "Мой скин"
	}
	description := strings.TrimSpace(r.FormValue("description"))
	buttonStyle := strings.TrimSpace(r.FormValue("button_style"))
	if buttonStyle == "" {
		buttonStyle = "round"
	}
	animationType := strings.TrimSpace(r.FormValue("animation_type"))
	if animationType == "" {
		animationType = "none"
	}

	slotsOrder := []string{"home", "search", "library", "player"}
	rawBySlot := make(map[string][]byte)
	var firstRaw []byte

	for _, slot := range slotsOrder {
		if f, _, err := r.FormFile(slot); err == nil {
			b, readErr := io.ReadAll(io.LimitReader(f, media.MaxImageBytes+1))
			f.Close()
			if readErr == nil && len(b) > 0 {
				rawBySlot[slot] = b
				if firstRaw == nil {
					firstRaw = b
				}
			}
		}
	}

	if len(rawBySlot) == 0 && r.MultipartForm != nil && len(r.MultipartForm.File["files"]) > 0 {
		for i, fh := range r.MultipartForm.File["files"] {
			if i >= len(slotsOrder) {
				break
			}
			f, err := fh.Open()
			if err != nil {
				continue
			}
			b, readErr := io.ReadAll(io.LimitReader(f, media.MaxImageBytes+1))
			f.Close()
			if readErr == nil && len(b) > 0 {
				rawBySlot[slotsOrder[i]] = b
				if firstRaw == nil {
					firstRaw = b
				}
			}
		}
	}

	if len(rawBySlot) == 0 {
		writeErr(w, http.StatusBadRequest, "upload 1 to 4 photos (fields: home, search, library, player or files)")
		return
	}

	firstImg, _, err := media.DecodeImage(firstRaw)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	accentPrimary, accentSecondary := media.ExtractAccentColors(firstImg)
	if v := strings.TrimSpace(r.FormValue("accent_color")); v != "" {
		accentPrimary = v
	}
	if v := strings.TrimSpace(r.FormValue("accent_secondary")); v != "" {
		accentSecondary = v
	}

	skinUUID := uuid.New()
	banners := make(map[string]string, 4)
	var firstURL string
	for _, slot := range slotsOrder {
		raw, ok := rawBySlot[slot]
		if !ok {
			continue
		}
		webpData, err := media.ProcessBanner(raw)
		if err != nil {
			writeErr(w, http.StatusBadRequest, fmt.Sprintf("slot %s: %v", slot, err))
			return
		}
		rel := path.Join("custom_skins", u.ProfileID.String(), fmt.Sprintf("%s_%s.webp", skinUUID.String(), slot))
		url, err := h.store.Save(r.Context(), rel, webpData)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, "failed to save custom skin banner")
			return
		}
		banners[slot] = url
		if firstURL == "" {
			firstURL = url
		}
	}
	for _, slot := range slotsOrder {
		if banners[slot] == "" {
			banners[slot] = firstURL
		}
	}

	bannersJSON, _ := json.Marshal(banners)
	now := time.Now().UTC()
	_, err = h.db.ExecContext(r.Context(), `
		INSERT INTO skins (
			id, name, description, banner_url, background_url, button_style,
			accent_color, accent_secondary, animation_type, is_public, is_preset, banners, owner_id, created_at, updated_at
		)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, false, false, ?, ?, ?, ?)
	`, skinUUID, name, description, banners["home"], banners["player"], buttonStyle,
		accentPrimary, accentSecondary, animationType, string(bannersJSON), u.ProfileID, now, now)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to create custom skin")
		return
	}

	pid := u.ProfileID
	writeJSON(w, http.StatusCreated, Skin{
		ID:              skinUUID,
		Name:            name,
		Description:     description,
		BannerURL:       banners["home"],
		BackgroundURL:   banners["player"],
		ButtonStyle:     buttonStyle,
		AccentColor:     accentPrimary,
		AccentSecondary: accentSecondary,
		AnimationType:   animationType,
		IsPublic:        false,
		IsPreset:        false,
		Banners:         banners,
		OwnerID:         &pid,
		CreatedAt:       now,
		UpdatedAt:       now,
	})
}

func (h *Handler) DeleteCustom(w http.ResponseWriter, r *http.Request) {
	u := auth.CurrentUser(r.Context())
	if u == nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid skin id")
		return
	}

	var bannersRaw string
	err = h.db.QueryRowContext(r.Context(), `
		SELECT banners FROM skins WHERE id = ? AND is_preset = false AND (owner_id = ? OR ? = true)
	`, id, u.ProfileID, u.IsAdmin).Scan(&bannersRaw)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "custom skin not found or cannot be deleted")
			return
		}
		writeErr(w, http.StatusInternalServerError, "failed to lookup skin")
		return
	}

	_, err = h.db.ExecContext(r.Context(), `
		DELETE FROM skins WHERE id = ? AND is_preset = false AND (owner_id = ? OR ? = true)
	`, id, u.ProfileID, u.IsAdmin)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to delete skin")
		return
	}

	var banners map[string]string
	if json.Unmarshal([]byte(bannersRaw), &banners) == nil {
		for _, url := range banners {
			_ = h.store.Delete(r.Context(), url)
		}
	}
	w.WriteHeader(http.StatusNoContent)
}
