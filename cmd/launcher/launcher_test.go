package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMetricsRingBuffer(t *testing.T) {
	ring := NewMetricsRing(3)
	if ring.Len() != 0 {
		t.Fatalf("expected empty ring, got %d", ring.Len())
	}
	if _, ok := ring.Latest(); ok {
		t.Fatalf("expected no latest point on empty ring")
	}

	for i := 1; i <= 5; i++ {
		ring.Push(MetricsPoint{Timestamp: int64(i), SystemCPU: float64(i * 10)})
	}

	if ring.Len() != 3 {
		t.Fatalf("expected len 3, got %d", ring.Len())
	}
	snap := ring.Snapshot()
	if len(snap) != 3 {
		t.Fatalf("expected snapshot len 3, got %d", len(snap))
	}
	wantTS := []int64{3, 4, 5}
	for i, w := range wantTS {
		if snap[i].Timestamp != w {
			t.Fatalf("snap[%d].Timestamp = %d, want %d", i, snap[i].Timestamp, w)
		}
	}
	latest, ok := ring.Latest()
	if !ok || latest.Timestamp != 5 {
		t.Fatalf("unexpected latest: %+v, ok=%v", latest, ok)
	}
}

func TestLogStoreAndANSIStripping(t *testing.T) {
	store := NewLogStore(10)
	store.Append("server", "\x1b[32mServer ready\x1b[0m\r\n")
	store.Append("web", "Vite running on http://localhost:5173")
	store.Append("mobile", "Metro waiting on exp://192.168.1.5:8081")

	all := store.List("all")
	if len(all) != 3 {
		t.Fatalf("expected 3 logs, got %d", len(all))
	}
	if all[0].Text != "Server ready" {
		t.Fatalf("expected ANSI stripped text 'Server ready', got %q", all[0].Text)
	}

	webLogs := store.List("web")
	if len(webLogs) != 1 || webLogs[0].Source != "web" {
		t.Fatalf("expected 1 web log, got %+v", webLogs)
	}

	store.Clear("web")
	if len(store.List("web")) != 0 || len(store.List("all")) != 2 {
		t.Fatalf("unexpected logs after clearing web: %+v", store.List("all"))
	}
}

func TestMetricsCollectorSampleOnce(t *testing.T) {
	logs := NewLogStore(50)
	mgr := NewManager("/tmp/backend", "/tmp/web", "/tmp/mobile", logs)
	collector := NewMetricsCollector(mgr, 180)

	p := collector.SampleOnce()
	if p.Timestamp == 0 {
		t.Fatalf("expected non-zero timestamp")
	}
	if p.TotalRAMGB <= 0 {
		t.Fatalf("expected positive TotalRAMGB, got %v", p.TotalRAMGB)
	}
	if collector.Ring().Len() != 1 {
		t.Fatalf("expected 1 point in ring, got %d", collector.Ring().Len())
	}
}

func TestHTTPEndpointsAndEmbeddedUI(t *testing.T) {
	logs := NewLogStore(100)
	logs.Append("server", "тестовая запись сервера")
	logs.Append("mobile", "exp://192.168.0.10:8081")

	mgr := NewManager("/tmp/backend", "/tmp/web", "/tmp/mobile", logs)
	metrics := NewMetricsCollector(mgr, 180)
	metrics.SampleOnce()

	router := newRouter(mgr, metrics, logs)

	// 1. Embedded UI files
	for _, path := range []string{"/", "/style.css", "/app.js"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s returned %d, want 200", path, rec.Code)
		}
		if path == "/" {
			body := rec.Body.String()
			if !strings.Contains(body, "My_Lab_Star_GO — Веб") || !strings.Contains(body, "My_Lab_Star_GO — Мобильное (Expo)") {
				t.Fatalf("index.html missing expected app cards")
			}
		}
	}

	// 2. GET /api/status
	{
		req := httptest.NewRequest(http.MethodGet, "/api/status", nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET /api/status = %d", rec.Code)
		}
		var st StatusResponse
		if err := json.Unmarshal(rec.Body.Bytes(), &st); err != nil {
			t.Fatalf("decode /api/status: %v", err)
		}
		if st.DBMode != "sqlite" || st.Server.State != StateStopped {
			t.Fatalf("unexpected initial status: %+v", st)
		}
	}

	// 3. POST /api/db-mode
	{
		req := httptest.NewRequest(http.MethodPost, "/api/db-mode", bytes.NewBufferString(`{"mode":"postgres"}`))
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("POST /api/db-mode = %d, body=%s", rec.Code, rec.Body.String())
		}
		var st StatusResponse
		if err := json.Unmarshal(rec.Body.Bytes(), &st); err != nil {
			t.Fatalf("decode db-mode response: %v", err)
		}
		if st.DBMode != "postgres" {
			t.Fatalf("expected dbMode postgres, got %q", st.DBMode)
		}
	}

	// 4. GET /api/metrics
	{
		req := httptest.NewRequest(http.MethodGet, "/api/metrics", nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET /api/metrics = %d", rec.Code)
		}
		var payload struct {
			Points []MetricsPoint `json:"points"`
			Latest MetricsPoint   `json:"latest"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
			t.Fatalf("decode /api/metrics: %v", err)
		}
		if len(payload.Points) != 1 || payload.Latest.TotalRAMGB <= 0 {
			t.Fatalf("unexpected metrics payload: %+v", payload)
		}
	}

	// 5. GET /api/logs and POST /api/logs/clear
	{
		req := httptest.NewRequest(http.MethodGet, "/api/logs?source=mobile", nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET /api/logs = %d", rec.Code)
		}
		var payload struct {
			Entries []LogEntry `json:"entries"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
			t.Fatalf("decode /api/logs: %v", err)
		}
		if len(payload.Entries) != 1 || !strings.Contains(payload.Entries[0].Text, "exp://") {
			t.Fatalf("unexpected mobile logs: %+v", payload.Entries)
		}

		clearReq := httptest.NewRequest(http.MethodPost, "/api/logs/clear?source=all", nil)
		clearRec := httptest.NewRecorder()
		router.ServeHTTP(clearRec, clearReq)
		if clearRec.Code != http.StatusOK {
			t.Fatalf("POST /api/logs/clear = %d", clearRec.Code)
		}
		if len(logs.List("all")) != 0 {
			t.Fatalf("expected logs to be cleared")
		}
	}
}

func TestWebModeDefaultsToDistAndSwitches(t *testing.T) {
	logs := NewLogStore(50)
	webDir := t.TempDir()
	mgr := NewManager(t.TempDir(), webDir, t.TempDir(), logs)
	router := newRouter(mgr, NewMetricsCollector(mgr, 10), logs)

	st := mgr.Status()
	if st.WebMode != WebModeDist {
		t.Fatalf("default webMode = %q, want dist", st.WebMode)
	}
	if st.DistReady {
		t.Fatalf("distReady should be false without dist/index.html")
	}

	post := func(body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/web-mode", strings.NewReader(body))
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		return rec
	}

	if rec := post(`{"mode":"dev"}`); rec.Code != http.StatusOK {
		t.Fatalf("switch to dev = %d: %s", rec.Code, rec.Body.String())
	}
	if mgr.Status().WebMode != WebModeDev {
		t.Fatalf("webMode not switched to dev")
	}
	if rec := post(`{"mode":"weird"}`); rec.Code != http.StatusConflict {
		t.Fatalf("invalid mode = %d, want 409", rec.Code)
	}

	// Mode cannot be changed while the web app is running.
	mgr.mu.Lock()
	mgr.web.status.State = StateRunning
	mgr.mu.Unlock()
	if rec := post(`{"mode":"dist"}`); rec.Code != http.StatusConflict {
		t.Fatalf("switch while running = %d, want 409", rec.Code)
	}
	mgr.mu.Lock()
	mgr.web.status.State = StateStopped
	mgr.mu.Unlock()

	if err := os.MkdirAll(filepath.Join(webDir, "dist"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(webDir, "dist", "index.html"), []byte("<!doctype html><html></html>"), 0o644); err != nil {
		t.Fatal(err)
	}
	if !mgr.Status().DistReady {
		t.Fatalf("distReady should be true when dist/index.html exists")
	}

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if !strings.Contains(rec.Body.String(), "Сборка dist (без Node, минимум RAM)") || !strings.Contains(rec.Body.String(), "Dev-режим (Vite, для правки кода)") {
		t.Fatalf("launcher UI missing web mode switch")
	}
}

func TestCheckServedSPA(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/html" {
			w.Header().Set("Content-Type", "text/html")
			_, _ = w.Write([]byte("<!doctype html><html><body>ok</body></html>"))
			return
		}
		http.NotFound(w, r)
	}))
	defer srv.Close()
	if err := checkServedSPA(srv.URL + "/html"); err != nil {
		t.Fatalf("expected SPA check to pass: %v", err)
	}
	if err := checkServedSPA(srv.URL + "/missing"); err == nil {
		t.Fatalf("expected SPA check to fail on 404")
	}
}
