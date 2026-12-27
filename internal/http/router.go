package apphttp

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/albums"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/jamendo"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/library"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/media"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/player"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/playlists"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/recommendations"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/search"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/skins"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/users"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

type Handlers struct {
	Auth            *auth.Handler
	Users           *users.Handler
	Tracks          *tracks.Handler
	Albums          *albums.Handler
	Playlists       *playlists.Handler
	Library         *library.Handler
	Player          *player.Handler
	Search          *search.Handler
	Recommendations *recommendations.Handler
	Skins           *skins.Handler
	Jamendo         *jamendo.Handler
	Media           *media.Handler
}

func NewRouter(cfg *config.Config, jwtMgr *auth.JWTManager, h Handlers) http.Handler {
	r := chi.NewRouter()

	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(60 * time.Second))
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   cfg.CORSOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "Range"},
		ExposedHeaders:   []string{"Content-Length", "Content-Range", "Accept-Ranges"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Get("/health", func(w http.ResponseWriter, _ *http.Request) {
		WriteJSON(w, http.StatusOK, map[string]string{
			"status":  "ok",
			"service": "my-lab-star-go",
			"db":      cfg.DBDriver,
		})
	})

	if h.Media != nil {
		r.Get("/media/*", h.Media.ServeMedia)
		r.Head("/media/*", h.Media.ServeMedia)
		r.Get("/skins/*", h.Media.ServePrefixed("skins"))
		r.Head("/skins/*", h.Media.ServePrefixed("skins"))
		for _, name := range []string{
			"home-header-bg.png",
			"search-header-bg.png",
			"library-header-bg.png",
			"album-header-bg.png",
		} {
			r.Get("/"+name, h.Media.ServeFile(name))
			r.Head("/"+name, h.Media.ServeFile(name))
		}
	}

	requireAuth := AuthRequired(jwtMgr)
	optAuth := OptionalAuth(jwtMgr)

	r.Route("/api", func(r chi.Router) {
		// Auth
		if h.Auth != nil {
			r.Route("/auth", func(r chi.Router) {
				r.Post("/register", h.Auth.Register)
				r.Post("/login", h.Auth.Login)
				r.Post("/refresh", h.Auth.Refresh)
				r.Post("/logout", h.Auth.Logout)
				r.With(requireAuth).Get("/me", h.Auth.Me)
				if h.Auth.OAuth() != nil {
					r.Get("/google", h.Auth.OAuth().GoogleLogin)
					r.Get("/google/callback", h.Auth.OAuth().GoogleCallback)
					r.Get("/github", h.Auth.OAuth().GitHubLogin)
					r.Get("/github/callback", h.Auth.OAuth().GitHubCallback)
				}
			})
		}

		// Users
		if h.Users != nil {
			r.Route("/users", func(r chi.Router) {
				r.Use(requireAuth)
				r.Get("/me", h.Users.GetMe)
				r.Put("/me", h.Users.UpdateMe)
			})
		}

		// Tracks / Songs
		if h.Tracks != nil {
			r.Route("/songs", func(r chi.Router) {
				r.Get("/", h.Tracks.List)
				r.Get("/featured", h.Tracks.Featured)
				r.Get("/made-for-you", h.Tracks.MadeForYou)
				r.Get("/trending", h.Tracks.Trending)
				r.Get("/browse-by-genre", h.Tracks.BrowseByGenre)
				r.Get("/{id}", h.Tracks.Get)
				r.Group(func(r chi.Router) {
					r.Use(requireAuth, AdminRequired)
					r.Post("/", h.Tracks.Create)
					r.Put("/{id}", h.Tracks.Update)
					r.Delete("/{id}", h.Tracks.Delete)
				})
			})
		}

		// Albums
		if h.Albums != nil {
			r.Route("/albums", func(r chi.Router) {
				r.Get("/", h.Albums.List)
				r.Get("/{id}", h.Albums.Get)
				r.Group(func(r chi.Router) {
					r.Use(requireAuth, AdminRequired)
					r.Post("/", h.Albums.Create)
					r.Put("/{id}", h.Albums.Update)
					r.Delete("/{id}", h.Albums.Delete)
				})
			})
		}

		// Playlists
		if h.Playlists != nil {
			r.Route("/playlists", func(r chi.Router) {
				r.Get("/", h.Playlists.ListPublic)
				r.With(requireAuth).Get("/me", h.Playlists.ListMine)
				r.With(optAuth).Get("/{id}", h.Playlists.Get)
				r.Group(func(r chi.Router) {
					r.Use(requireAuth)
					r.Post("/", h.Playlists.Create)
					r.Put("/{id}", h.Playlists.Update)
					r.Delete("/{id}", h.Playlists.Delete)
					r.Post("/{id}/tracks", h.Playlists.AddTrack)
					r.Delete("/{id}/tracks/{track_id}", h.Playlists.RemoveTrack)
				})
			})
		}

		// Library (server-side likes & saved albums)
		if h.Library != nil {
			r.Route("/library", func(r chi.Router) {
				r.Use(requireAuth)
				r.Get("/likes", h.Library.ListLikes)
				r.Post("/likes", h.Library.LikeTrack)
				r.Post("/likes/{track_id}", h.Library.LikeTrack)
				r.Delete("/likes", h.Library.UnlikeTrack)
				r.Delete("/likes/{track_id}", h.Library.UnlikeTrack)

				r.Get("/albums", h.Library.ListSavedAlbums)
				r.Post("/albums", h.Library.SaveAlbum)
				r.Post("/albums/{album_id}", h.Library.SaveAlbum)
				r.Delete("/albums", h.Library.UnsaveAlbum)
				r.Delete("/albums/{album_id}", h.Library.UnsaveAlbum)
			})
		}

		// Player
		if h.Player != nil {
			r.Route("/player", func(r chi.Router) {
				r.Use(requireAuth)
				r.Post("/play", h.Player.RecordPlay)
				r.Get("/history", h.Player.History)
			})
		}

		// Search
		if h.Search != nil {
			r.Get("/search", h.Search.Search)
		}

		// Recommendations
		if h.Recommendations != nil {
			r.With(requireAuth).Get("/recommendations", h.Recommendations.Get)
		}

		// Skins & Themes
		if h.Skins != nil {
			r.Route("/skins", func(r chi.Router) {
				r.With(optAuth).Get("/presets", h.Skins.ListPresets)
				r.With(optAuth).Get("/", h.Skins.ListAll)
				r.With(optAuth).Get("/active", h.Skins.GetActive)
				r.With(optAuth).Get("/{id}", h.Skins.Get)
				r.With(optAuth).Get("/{id}/banners", h.Skins.GetBanners)
				r.Group(func(r chi.Router) {
					r.Use(requireAuth)
					r.Post("/{id}/activate", h.Skins.Activate)
					r.Post("/{id}/banners/{slot}", h.Skins.UploadBanner)
					r.Delete("/{id}/banners/{slot}", h.Skins.ResetBanner)
					r.Post("/create-custom", h.Skins.CreateCustom)
					r.Delete("/{id}", h.Skins.DeleteCustom)
				})
			})
		}

		// Jamendo
		if h.Jamendo != nil {
			r.Route("/jamendo", func(r chi.Router) {
				r.Get("/search", h.Jamendo.Search)
				r.With(optAuth).Get("/discover", h.Jamendo.Discover)
				r.With(requireAuth, AdminRequired).Post("/import", h.Jamendo.Import)
			})
		}

		// Admin media upload
		if h.Media != nil {
			r.Route("/upload", func(r chi.Router) {
				r.Use(requireAuth, AdminRequired)
				r.Post("/image", h.Media.UploadImage)
				r.Post("/audio", h.Media.UploadAudio)
			})
		}
	})

	// Optional built frontend SPA serving from WEB_DIST_DIR (single-binary mode)
	if cfg.WebDistDir != "" {
		if st, err := os.Stat(cfg.WebDistDir); err == nil && st.IsDir() {
			r.NotFound(spaHandler(cfg.WebDistDir))
		}
	}

	return r
}

func spaHandler(distDir string) http.HandlerFunc {
	absDir, _ := filepath.Abs(distDir)
	fs := http.FileServer(http.Dir(absDir))
	indexPath := filepath.Join(absDir, "index.html")

	return func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") || r.URL.Path == "/api" ||
			strings.HasPrefix(r.URL.Path, "/media/") || r.URL.Path == "/health" {
			WriteError(w, http.StatusNotFound, "not found")
			return
		}
		clean := strings.TrimPrefix(filepath.Clean("/"+r.URL.Path), string(filepath.Separator))
		candidate := filepath.Join(absDir, clean)
		if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
			fs.ServeHTTP(w, r)
			return
		}
		if _, err := os.Stat(indexPath); err == nil {
			http.ServeFile(w, r, indexPath)
			return
		}
		http.NotFound(w, r)
	}
}
