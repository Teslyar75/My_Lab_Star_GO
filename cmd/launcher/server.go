package main

import (
	"embed"
	"encoding/json"
	"io/fs"
	"net/http"

	"github.com/skip2/go-qrcode"
)

//go:embed ui/*
var uiFS embed.FS

func newRouter(mgr *Manager, metrics *MetricsCollector, logs *LogStore) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/status", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, mgr.Status())
	})

	mux.HandleFunc("GET /api/metrics", func(w http.ResponseWriter, r *http.Request) {
		points := metrics.Ring().Snapshot()
		latest, _ := metrics.Ring().Latest()
		writeJSON(w, http.StatusOK, map[string]any{
			"points": points,
			"latest": latest,
		})
	})

	mux.HandleFunc("GET /api/logs", func(w http.ResponseWriter, r *http.Request) {
		source := r.URL.Query().Get("source")
		writeJSON(w, http.StatusOK, map[string]any{
			"entries": logs.List(source),
		})
	})

	mux.HandleFunc("POST /api/logs/clear", func(w http.ResponseWriter, r *http.Request) {
		source := r.URL.Query().Get("source")
		logs.Clear(source)
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	})

	mux.HandleFunc("POST /api/db-mode", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Mode string `json:"mode"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "неверный JSON"})
			return
		}
		if err := mgr.SetDBMode(body.Mode); err != nil {
			writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, mgr.Status())
	})

	mux.HandleFunc("POST /api/web-mode", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Mode string `json:"mode"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "неверный JSON"})
			return
		}
		if err := mgr.SetWebMode(body.Mode); err != nil {
			writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, mgr.Status())
	})

	mux.HandleFunc("POST /api/app/web/toggle", func(w http.ResponseWriter, r *http.Request) {
		action, err := mgr.ToggleApp("web")
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"action": action, "status": mgr.Status()})
	})

	mux.HandleFunc("POST /api/app/mobile/toggle", func(w http.ResponseWriter, r *http.Request) {
		action, err := mgr.ToggleApp("mobile")
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"action": action, "status": mgr.Status()})
	})

	mux.HandleFunc("POST /api/app/web/open", func(w http.ResponseWriter, r *http.Request) {
		st := mgr.Status()
		url := st.Web.URL
		if url == "" {
			if st.WebMode == WebModeDev {
				url = "http://localhost:5173"
			} else {
				url = "http://localhost:8080"
			}
		}
		openURL(url)
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	})

	mux.HandleFunc("GET /api/mobile/qr", func(w http.ResponseWriter, r *http.Request) {
		mobileURL := mgr.MobileURL()
		if mobileURL == "" {
			http.NotFound(w, r)
			return
		}
		png, err := qrcode.Encode(mobileURL, qrcode.Medium, 256)
		if err != nil {
			http.Error(w, "не удалось создать QR-код", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write(png)
	})

	mux.HandleFunc("POST /api/stop-all", func(w http.ResponseWriter, r *http.Request) {
		mgr.StopAll()
		writeJSON(w, http.StatusOK, mgr.Status())
	})

	sub, err := fs.Sub(uiFS, "ui")
	if err != nil {
		panic(err)
	}
	mux.Handle("GET /", http.FileServer(http.FS(sub)))

	return mux
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}
