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

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("database connect: %v", err)
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool); err != nil {
		log.Fatalf("database migrate: %v", err)
	}
	log.Println("database migrations applied successfully")

	store, err := storage.NewLocalStorage(cfg.MediaDir, "/media")
	if err != nil {
		log.Fatalf("init local storage: %v", err)
	}

	jwtMgr := auth.NewJWTManager(cfg.JWTSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL)
	authSvc := auth.NewService(pool, jwtMgr, cfg)
	oauthHandler := auth.NewOAuthHandler(authSvc, cfg)
	recSvc := recommendations.NewService(pool)

	router := apphttp.NewRouter(cfg, jwtMgr, apphttp.Handlers{
		Auth:            auth.NewHandler(authSvc, oauthHandler),
		Users:           users.NewHandler(pool),
		Tracks:          tracks.NewHandler(pool),
		Albums:          albums.NewHandler(pool),
		Playlists:       playlists.NewHandler(pool),
		Library:         library.NewHandler(pool),
		Player:          player.NewHandler(pool),
		Search:          search.NewHandler(pool),
		Recommendations: recommendations.NewHandler(recSvc),
		Skins:           skins.NewHandler(pool, store),
		Jamendo:         jamendo.NewHandler(pool, store, cfg.JamendoClientID),
		Media:           media.NewHandler(store),
	})

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("My_Lab_Star_GO API listening on :%s", cfg.Port)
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
