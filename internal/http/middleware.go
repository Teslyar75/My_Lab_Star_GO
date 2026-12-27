package apphttp

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
)

func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func WriteError(w http.ResponseWriter, status int, msg string) {
	WriteJSON(w, status, map[string]string{"error": msg})
}

func extractBearer(r *http.Request) string {
	h := strings.TrimSpace(r.Header.Get("Authorization"))
	if len(h) > 7 && strings.EqualFold(h[:7], "Bearer ") {
		return strings.TrimSpace(h[7:])
	}
	return ""
}

// AuthRequired verifies the Bearer access token and attaches auth.UserContext.
func AuthRequired(jwtMgr *auth.JWTManager) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			tok := extractBearer(r)
			if tok == "" {
				WriteError(w, http.StatusUnauthorized, "missing bearer token")
				return
			}
			claims, err := jwtMgr.Parse(tok, auth.TokenTypeAccess)
			if err != nil {
				WriteError(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}
			ctx := auth.WithUser(r.Context(), &auth.UserContext{
				UserID:    claims.UserID,
				ProfileID: claims.ProfileID,
				Email:     claims.Email,
				IsAdmin:   claims.IsAdmin,
			})
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// OptionalAuth attaches auth.UserContext when a valid Bearer token is present, without failing guests.
func OptionalAuth(jwtMgr *auth.JWTManager) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if tok := extractBearer(r); tok != "" {
				if claims, err := jwtMgr.Parse(tok, auth.TokenTypeAccess); err == nil {
					ctx := auth.WithUser(r.Context(), &auth.UserContext{
						UserID:    claims.UserID,
						ProfileID: claims.ProfileID,
						Email:     claims.Email,
						IsAdmin:   claims.IsAdmin,
					})
					r = r.WithContext(ctx)
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

// AdminRequired requires an authenticated admin user (email in ADMIN_EMAILS).
func AdminRequired(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		u := auth.CurrentUser(r.Context())
		if u == nil {
			WriteError(w, http.StatusUnauthorized, "unauthorized")
			return
		}
		if !u.IsAdmin {
			WriteError(w, http.StatusForbidden, "admin access required")
			return
		}
		next.ServeHTTP(w, r)
	})
}
