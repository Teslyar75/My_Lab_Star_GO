package auth

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"golang.org/x/oauth2"
	"golang.org/x/oauth2/github"
	"golang.org/x/oauth2/google"
)

type OAuthHandler struct {
	svc    *Service
	cfg    *config.Config
	google *oauth2.Config
	github *oauth2.Config
}

func NewOAuthHandler(svc *Service, cfg *config.Config) *OAuthHandler {
	h := &OAuthHandler{svc: svc, cfg: cfg}
	if cfg.GoogleClientID != "" && cfg.GoogleClientSecret != "" {
		h.google = &oauth2.Config{
			ClientID:     cfg.GoogleClientID,
			ClientSecret: cfg.GoogleClientSecret,
			RedirectURL:  cfg.GoogleRedirectURL,
			Scopes:       []string{"openid", "email", "profile"},
			Endpoint:     google.Endpoint,
		}
	}
	if cfg.GitHubClientID != "" && cfg.GitHubClientSecret != "" {
		h.github = &oauth2.Config{
			ClientID:     cfg.GitHubClientID,
			ClientSecret: cfg.GitHubClientSecret,
			RedirectURL:  cfg.GitHubRedirectURL,
			Scopes:       []string{"read:user", "user:email"},
			Endpoint:     github.Endpoint,
		}
	}
	return h
}

func randomState() string {
	b := make([]byte, 24)
	_, _ = rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

func setStateCookie(w http.ResponseWriter, state string) {
	http.SetCookie(w, &http.Cookie{
		Name:     "oauth_state",
		Value:    state,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   300,
	})
}

func verifyStateCookie(r *http.Request) bool {
	c, err := r.Cookie("oauth_state")
	if err != nil || c.Value == "" {
		return false
	}
	return c.Value == r.URL.Query().Get("state")
}

func (h *OAuthHandler) GoogleLogin(w http.ResponseWriter, r *http.Request) {
	if h.google == nil {
		writeErr(w, http.StatusServiceUnavailable, "Google OAuth is not configured")
		return
	}
	state := randomState()
	setStateCookie(w, state)
	http.Redirect(w, r, h.google.AuthCodeURL(state, oauth2.AccessTypeOnline), http.StatusTemporaryRedirect)
}

func (h *OAuthHandler) GoogleCallback(w http.ResponseWriter, r *http.Request) {
	if h.google == nil {
		writeErr(w, http.StatusServiceUnavailable, "Google OAuth is not configured")
		return
	}
	if !verifyStateCookie(r) {
		writeErr(w, http.StatusBadRequest, "invalid oauth state")
		return
	}
	code := r.URL.Query().Get("code")
	if code == "" {
		writeErr(w, http.StatusBadRequest, "missing code")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	tok, err := h.google.Exchange(ctx, code)
	if err != nil {
		writeErr(w, http.StatusUnauthorized, "failed to exchange google code")
		return
	}
	client := h.google.Client(ctx, tok)
	resp, err := client.Get("https://www.googleapis.com/oauth2/v2/userinfo")
	if err != nil {
		writeErr(w, http.StatusBadGateway, "failed to fetch google profile")
		return
	}
	defer resp.Body.Close()

	var profile struct {
		ID      string `json:"id"`
		Email   string `json:"email"`
		Name    string `json:"name"`
		Picture string `json:"picture"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&profile); err != nil || profile.Email == "" {
		writeErr(w, http.StatusBadGateway, "invalid google profile")
		return
	}

	res, err := h.svc.UpsertOAuthUser(ctx, "google", profile.ID, profile.Email, profile.Name, profile.Picture)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to sign in user")
		return
	}
	h.redirectWithTokens(w, r, res.Tokens)
}

func (h *OAuthHandler) GitHubLogin(w http.ResponseWriter, r *http.Request) {
	if h.github == nil {
		writeErr(w, http.StatusServiceUnavailable, "GitHub OAuth is not configured")
		return
	}
	state := randomState()
	setStateCookie(w, state)
	http.Redirect(w, r, h.github.AuthCodeURL(state), http.StatusTemporaryRedirect)
}

func (h *OAuthHandler) GitHubCallback(w http.ResponseWriter, r *http.Request) {
	if h.github == nil {
		writeErr(w, http.StatusServiceUnavailable, "GitHub OAuth is not configured")
		return
	}
	if !verifyStateCookie(r) {
		writeErr(w, http.StatusBadRequest, "invalid oauth state")
		return
	}
	code := r.URL.Query().Get("code")
	if code == "" {
		writeErr(w, http.StatusBadRequest, "missing code")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	tok, err := h.github.Exchange(ctx, code)
	if err != nil {
		writeErr(w, http.StatusUnauthorized, "failed to exchange github code")
		return
	}
	client := h.github.Client(ctx, tok)
	resp, err := client.Get("https://api.github.com/user")
	if err != nil {
		writeErr(w, http.StatusBadGateway, "failed to fetch github profile")
		return
	}
	defer resp.Body.Close()

	var profile struct {
		ID        int64  `json:"id"`
		Login     string `json:"login"`
		Name      string `json:"name"`
		Email     string `json:"email"`
		AvatarURL string `json:"avatar_url"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&profile); err != nil {
		writeErr(w, http.StatusBadGateway, "invalid github profile")
		return
	}

	email := profile.Email
	if email == "" {
		if eResp, err := client.Get("https://api.github.com/user/emails"); err == nil {
			defer eResp.Body.Close()
			var emails []struct {
				Email    string `json:"email"`
				Primary  bool   `json:"primary"`
				Verified bool   `json:"verified"`
			}
			if json.NewDecoder(eResp.Body).Decode(&emails) == nil {
				for _, e := range emails {
					if e.Primary && e.Verified {
						email = e.Email
						break
					}
				}
				if email == "" && len(emails) > 0 {
					email = emails[0].Email
				}
			}
		}
	}
	if email == "" {
		email = fmt.Sprintf("%d+%s@users.noreply.github.com", profile.ID, profile.Login)
	}
	name := profile.Name
	if name == "" {
		name = profile.Login
	}

	res, err := h.svc.UpsertOAuthUser(ctx, "github", fmt.Sprintf("%d", profile.ID), email, name, profile.AvatarURL)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to sign in user")
		return
	}
	h.redirectWithTokens(w, r, res.Tokens)
}

func (h *OAuthHandler) redirectWithTokens(w http.ResponseWriter, r *http.Request, tokens *TokenPair) {
	q := url.Values{}
	q.Set("access_token", tokens.AccessToken)
	q.Set("refresh_token", tokens.RefreshToken)
	target := h.cfg.FrontendURL + "/auth/callback#" + q.Encode()
	http.Redirect(w, r, target, http.StatusTemporaryRedirect)
}
