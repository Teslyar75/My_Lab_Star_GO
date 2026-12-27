package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/albums"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	apphttp "github.com/Teslyar75/My_Lab_Star_GO/internal/http"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/jamendo"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/library"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/media"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/player"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/playlists"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/recommendations"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/search"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/skins"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/storage"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/users"
)

func main() {
	cfg := config.Load()

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	database, err := db.Connect(ctx, cfg)
	if err != nil {
		log.Fatalf("database connect (%s): %v", cfg.DBDriver, err)
	}
	defer database.Close()

	if err := db.Migrate(ctx, database); err != nil {
		log.Fatalf("database migrate (%s): %v", cfg.DBDriver, err)
	}
	log.Printf("database ready (driver=%s)", database.Driver())

	store, err := storage.NewLocalStorage(cfg.MediaDir, "/media")
	if err != nil {
		log.Fatalf("init local storage: %v", err)
	}

	jwtMgr := auth.NewJWTManager(cfg.JWTSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL)
	authSvc := auth.NewService(database, jwtMgr, cfg)
	oauthHandler := auth.NewOAuthHandler(authSvc, cfg)
	recSvc := recommendations.NewService(database)

	router := apphttp.NewRouter(cfg, jwtMgr, apphttp.Handlers{
		Auth:            auth.NewHandler(authSvc, oauthHandler),
		Users:           users.NewHandler(database),
		Tracks:          tracks.NewHandler(database),
		Albums:          albums.NewHandler(database),
		Playlists:       playlists.NewHandler(database),
		Library:         library.NewHandler(database),
		Player:          player.NewHandler(database),
		Search:          search.NewHandler(database),
		Recommendations: recommendations.NewHandler(recSvc),
		Skins:           skins.NewHandler(database, store),
		Jamendo:         jamendo.NewHandler(database, store, cfg.JamendoClientID),
		Media:           media.NewHandler(store),
	})

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("My_Lab_Star_GO API listening on http://localhost:%s (db=%s)", cfg.Port, database.Driver())
		if cfg.WebDistDir != "" {
			log.Printf("serving SPA frontend from %s", cfg.WebDistDir)
		}
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("graceful shutdown error: %v", err)
	}
	log.Println("server stopped")
}
