package apphttp

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"github.com/google/uuid"
)

func TestHealthAndAuthMiddleware(t *testing.T) {
	cfg := &config.Config{
		CORSOrigins: []string{"http://localhost:5173"},
	}
	jwtMgr := auth.NewJWTManager("test-secret", 30*time.Minute, 24*time.Hour)
	r := NewRouter(cfg, jwtMgr, Handlers{})

	// 1. Health endpoint
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /health, got %d", rec.Code)
	}

	// 2. AuthRequired & AdminRequired middleware chain
	protected := AuthRequired(jwtMgr)(AdminRequired(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		WriteJSON(w, http.StatusOK, map[string]string{"ok": "admin"})
	})))

	// Missing token -> 401
	rec1 := httptest.NewRecorder()
	protected.ServeHTTP(rec1, httptest.NewRequest(http.MethodGet, "/admin", nil))
	if rec1.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without token, got %d", rec1.Code)
	}

	// Non-admin token -> 403
	userPair, _ := jwtMgr.GeneratePair(uuid.New(), uuid.New(), "user@example.com", false)
	reqUser := httptest.NewRequest(http.MethodGet, "/admin", nil)
	reqUser.Header.Set("Authorization", "Bearer "+userPair.AccessToken)
	rec2 := httptest.NewRecorder()
	protected.ServeHTTP(rec2, reqUser)
	if rec2.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-admin, got %d", rec2.Code)
	}

	// Admin token -> 200
	adminPair, _ := jwtMgr.GeneratePair(uuid.New(), uuid.New(), "admin@example.com", true)
	reqAdmin := httptest.NewRequest(http.MethodGet, "/admin", nil)
	reqAdmin.Header.Set("Authorization", "Bearer "+adminPair.AccessToken)
	rec3 := httptest.NewRecorder()
	protected.ServeHTTP(rec3, reqAdmin)
	if rec3.Code != http.StatusOK {
		t.Fatalf("expected 200 for admin, got %d", rec3.Code)
	}
}
