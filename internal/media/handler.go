package media

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/storage"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type Handler struct {
	store storage.Storage
}

func NewHandler(store storage.Storage) *Handler {
	return &Handler{store: store}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func (h *Handler) UploadImage(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, MaxImageBytes+1<<20)
	if err := r.ParseMultipartForm(MaxImageBytes); err != nil {
		writeErr(w, http.StatusBadRequest, "image file too large (max 10MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeErr(w, http.StatusBadRequest, "missing multipart field 'file'")
		return
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, MaxImageBytes+1))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to read image")
		return
	}
	if len(data) > MaxImageBytes {
		writeErr(w, http.StatusRequestEntityTooLarge, "image exceeds 10MB limit")
		return
	}
	_, format, err := DecodeImage(data)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid image format (supported: jpg, png, webp)")
		return
	}

	ext := "." + format
	if format == "jpeg" {
		ext = ".jpg"
	} else if origExt := strings.ToLower(filepath.Ext(header.Filename)); origExt == ".jpg" || origExt == ".jpeg" || origExt == ".png" || origExt == ".webp" {
		ext = origExt
	}

	relPath := path.Join("images", uuid.NewString()+ext)
	url, err := h.store.Save(r.Context(), relPath, data)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to save image")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"url": url, "path": relPath})
}

func (h *Handler) UploadAudio(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, MaxAudioBytes+1<<20)
	if err := r.ParseMultipartForm(MaxAudioBytes); err != nil {
		writeErr(w, http.StatusBadRequest, "audio file too large (max 50MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeErr(w, http.StatusBadRequest, "missing multipart field 'file'")
		return
	}
	defer file.Close()

	ext := strings.ToLower(filepath.Ext(header.Filename))
	switch ext {
	case ".mp3", ".wav", ".ogg", ".flac", ".m4a", ".aac":
	default:
		writeErr(w, http.StatusBadRequest, "unsupported audio extension (mp3, wav, ogg, flac, m4a, aac)")
		return
	}

	data, err := io.ReadAll(io.LimitReader(file, MaxAudioBytes+1))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to read audio")
		return
	}
	if len(data) > MaxAudioBytes {
		writeErr(w, http.StatusRequestEntityTooLarge, "audio exceeds 50MB limit")
		return
	}

	relPath := path.Join("songs", uuid.NewString()+ext)
	url, err := h.store.Save(r.Context(), relPath, data)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to save audio")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"url": url, "path": relPath})
}

// ServeMedia serves stored media with full HTTP Range / 206 Partial Content support via http.ServeContent.
func (h *Handler) ServeMedia(w http.ResponseWriter, r *http.Request) {
	relPath := chi.URLParam(r, "*")
	if relPath == "" {
		relPath = strings.TrimPrefix(r.URL.Path, "/media/")
	}
	h.serveRelPath(w, r, relPath)
}

// ServePrefixed serves files under a storage subdirectory (e.g. "/skins/*" -> "skins/...").
func (h *Handler) ServePrefixed(prefix string) http.HandlerFunc {
	cleanPrefix := strings.Trim(prefix, "/")
	urlPrefix := "/" + cleanPrefix + "/"
	return func(w http.ResponseWriter, r *http.Request) {
		rel := chi.URLParam(r, "*")
		if rel == "" {
			rel = strings.TrimPrefix(r.URL.Path, urlPrefix)
		}
		h.serveRelPath(w, r, path.Join(cleanPrefix, rel))
	}
}

// ServeFile serves a single fixed file from storage (e.g. "home-header-bg.png").
func (h *Handler) ServeFile(relPath string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		h.serveRelPath(w, r, relPath)
	}
}

func (h *Handler) serveRelPath(w http.ResponseWriter, r *http.Request, relPath string) {
	info, err := h.store.Open(r.Context(), relPath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) || errors.Is(err, storage.ErrInvalidPath) {
			http.NotFound(w, r)
			return
		}
		http.Error(w, "failed to open media", http.StatusInternalServerError)
		return
	}
	defer info.Reader.Close()

	if ct := mime.TypeByExtension(strings.ToLower(filepath.Ext(info.Name))); ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	w.Header().Set("Accept-Ranges", "bytes")
	w.Header().Set("Cache-Control", "public, max-age=86400")
	http.ServeContent(w, r, info.Name, info.ModTime, info.Reader)
}
