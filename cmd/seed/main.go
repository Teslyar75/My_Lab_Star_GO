package main

import (
	"context"
	"log"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type seedAlbum struct {
	Title       string
	Artist      string
	ImageURL    string
	ReleaseYear int
}

type seedTrack struct {
	Title      string
	Artist     string
	AlbumIndex int // -1 for standalone single
	Duration   int
	FileURL    string
	ImageURL   string
	Genre      string
}

var demoAlbums = []seedAlbum{
	{Title: "Urban Nights", Artist: "Various Artists", ImageURL: "/media/albums/1.jpg", ReleaseYear: 2024},
	{Title: "Coastal Dreaming", Artist: "Various Artists", ImageURL: "/media/albums/2.jpg", ReleaseYear: 2024},
	{Title: "Midnight Sessions", Artist: "Various Artists", ImageURL: "/media/albums/3.jpg", ReleaseYear: 2024},
	{Title: "Eastern Dreams", Artist: "Various Artists", ImageURL: "/media/albums/4.jpg", ReleaseYear: 2024},
}

// Explicit AlbumIndex fixes the old seed.py off-by-one slicing bug across the 18 demo tracks.
var demoTracks = []seedTrack{
	// Album 0: Urban Nights (4 tracks)
	{Title: "City Rain", Artist: "Urban Echo", AlbumIndex: 0, Duration: 39, FileURL: "/media/songs/7.mp3", ImageURL: "/media/cover-images/7.jpg", Genre: "Electronic"},
	{Title: "Neon Lights", Artist: "Night Runners", AlbumIndex: 0, Duration: 36, FileURL: "/media/songs/5.mp3", ImageURL: "/media/cover-images/5.jpg", Genre: "Synthwave"},
	{Title: "Urban Jungle", Artist: "City Lights", AlbumIndex: 0, Duration: 36, FileURL: "/media/songs/15.mp3", ImageURL: "/media/cover-images/15.jpg", Genre: "Electronic"},
	{Title: "Neon Dreams", Artist: "Cyber Pulse", AlbumIndex: 0, Duration: 39, FileURL: "/media/songs/13.mp3", ImageURL: "/media/cover-images/13.jpg", Genre: "Synthwave"},

	// Album 1: Coastal Dreaming (4 tracks)
	{Title: "Summer Daze", Artist: "Coastal Kids", AlbumIndex: 1, Duration: 24, FileURL: "/media/songs/4.mp3", ImageURL: "/media/cover-images/4.jpg", Genre: "Indie"},
	{Title: "Ocean Waves", Artist: "Coastal Drift", AlbumIndex: 1, Duration: 28, FileURL: "/media/songs/9.mp3", ImageURL: "/media/cover-images/9.jpg", Genre: "Chillout"},
	{Title: "Crystal Rain", Artist: "Echo Valley", AlbumIndex: 1, Duration: 39, FileURL: "/media/songs/16.mp3", ImageURL: "/media/cover-images/16.jpg", Genre: "Ambient"},
	{Title: "Starlight", Artist: "Luna Bay", AlbumIndex: 1, Duration: 30, FileURL: "/media/songs/10.mp3", ImageURL: "/media/cover-images/10.jpg", Genre: "Indie"},

	// Album 2: Midnight Sessions (3 tracks)
	{Title: "Stay With Me", Artist: "Sarah Mitchell", AlbumIndex: 2, Duration: 46, FileURL: "/media/songs/1.mp3", ImageURL: "/media/cover-images/1.jpg", Genre: "Pop"},
	{Title: "Midnight Drive", Artist: "The Wanderers", AlbumIndex: 2, Duration: 41, FileURL: "/media/songs/2.mp3", ImageURL: "/media/cover-images/2.jpg", Genre: "Rock"},
	{Title: "Moonlight Dance", Artist: "Silver Shadows", AlbumIndex: 2, Duration: 27, FileURL: "/media/songs/14.mp3", ImageURL: "/media/cover-images/14.jpg", Genre: "Pop"},

	// Album 3: Eastern Dreams (3 tracks)
	{Title: "Lost in Tokyo", Artist: "Electric Dreams", AlbumIndex: 3, Duration: 24, FileURL: "/media/songs/3.mp3", ImageURL: "/media/cover-images/3.jpg", Genre: "Electronic"},
	{Title: "Neon Tokyo", Artist: "Future Pulse", AlbumIndex: 3, Duration: 39, FileURL: "/media/songs/17.mp3", ImageURL: "/media/cover-images/17.jpg", Genre: "Synthwave"},
	{Title: "Purple Sunset", Artist: "Dream Valley", AlbumIndex: 3, Duration: 17, FileURL: "/media/songs/12.mp3", ImageURL: "/media/cover-images/12.jpg", Genre: "Chillout"},

	// Standalone singles (4 tracks)
	{Title: "Mountain High", Artist: "The Wild Ones", AlbumIndex: -1, Duration: 40, FileURL: "/media/songs/6.mp3", ImageURL: "/media/cover-images/6.jpg", Genre: "Rock"},
	{Title: "Desert Wind", Artist: "Sahara Sons", AlbumIndex: -1, Duration: 28, FileURL: "/media/songs/8.mp3", ImageURL: "/media/cover-images/8.jpg", Genre: "Ambient"},
	{Title: "Winter Dreams", Artist: "Arctic Pulse", AlbumIndex: -1, Duration: 29, FileURL: "/media/songs/11.mp3", ImageURL: "/media/cover-images/11.jpg", Genre: "Ambient"},
	{Title: "Midnight Blues", Artist: "Jazz Cats", AlbumIndex: -1, Duration: 29, FileURL: "/media/songs/18.mp3", ImageURL: "/media/cover-images/18.jpg", Genre: "Jazz"},
}

func main() {
	cfg := config.Load()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("connect db: %v", err)
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool); err != nil {
		log.Fatalf("migrate db: %v", err)
	}

	// 1. Demo user test@example.com / test123
	var profileID uuid.UUID
	err = pool.QueryRow(ctx, `
		SELECT up.id FROM auth_users au JOIN user_profiles up ON up.auth_user_id = au.id WHERE au.email = $1
	`, "test@example.com").Scan(&profileID)
	if err == pgx.ErrNoRows {
		hash, err := auth.HashPassword("test123")
		if err != nil {
			log.Fatalf("hash demo password: %v", err)
		}
		var userID uuid.UUID
		if err := pool.QueryRow(ctx, `
			INSERT INTO auth_users (email, password_hash) VALUES ($1, $2) RETURNING id
		`, "test@example.com", hash).Scan(&userID); err != nil {
			log.Fatalf("insert demo auth_user: %v", err)
		}
		var skinID *uuid.UUID
		var sid uuid.UUID
		if pool.QueryRow(ctx, `SELECT id FROM skins WHERE name = 'Стандартный' AND is_preset = true LIMIT 1`).Scan(&sid) == nil {
			skinID = &sid
		}
		if err := pool.QueryRow(ctx, `
			INSERT INTO user_profiles (auth_user_id, username, active_skin_id) VALUES ($1, $2, $3) RETURNING id
		`, userID, "testuser", skinID).Scan(&profileID); err != nil {
			log.Fatalf("insert demo profile: %v", err)
		}
		log.Println("created demo user: test@example.com / test123")
	} else if err != nil {
		log.Fatalf("query demo user: %v", err)
	} else {
		log.Println("demo user already exists: test@example.com")
	}

	// 2. Albums (idempotent by title)
	albumIDs := make([]uuid.UUID, len(demoAlbums))
	for i, a := range demoAlbums {
		var id uuid.UUID
		err := pool.QueryRow(ctx, `SELECT id FROM albums WHERE title = $1 LIMIT 1`, a.Title).Scan(&id)
		if err == pgx.ErrNoRows {
			if err := pool.QueryRow(ctx, `
				INSERT INTO albums (title, artist, image_url, release_year)
				VALUES ($1, $2, $3, $4) RETURNING id
			`, a.Title, a.Artist, a.ImageURL, a.ReleaseYear).Scan(&id); err != nil {
				log.Fatalf("insert album %s: %v", a.Title, err)
			}
		} else if err != nil {
			log.Fatalf("query album %s: %v", a.Title, err)
		}
		albumIDs[i] = id
	}
	log.Printf("seeded %d albums", len(albumIDs))

	// 3. Tracks (18 tracks with explicit album mapping)
	trackIDs := make([]uuid.UUID, 0, len(demoTracks))
	for _, tr := range demoTracks {
		var albumID *uuid.UUID
		if tr.AlbumIndex >= 0 && tr.AlbumIndex < len(albumIDs) {
			id := albumIDs[tr.AlbumIndex]
			albumID = &id
		}
		var id uuid.UUID
		err := pool.QueryRow(ctx, `SELECT id FROM tracks WHERE title = $1 AND artist = $2 LIMIT 1`, tr.Title, tr.Artist).Scan(&id)
		if err == pgx.ErrNoRows {
			if err := pool.QueryRow(ctx, `
				INSERT INTO tracks (title, artist, album_id, duration, file_url, image_url, genre)
				VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id
			`, tr.Title, tr.Artist, albumID, tr.Duration, tr.FileURL, tr.ImageURL, tr.Genre).Scan(&id); err != nil {
				log.Fatalf("insert track %s: %v", tr.Title, err)
			}
		} else if err != nil {
			log.Fatalf("query track %s: %v", tr.Title, err)
		}
		trackIDs = append(trackIDs, id)
	}
	log.Printf("seeded %d tracks", len(trackIDs))

	// 4. Demo playlist "My Favorite Songs" with first 5 tracks
	var playlistID uuid.UUID
	err = pool.QueryRow(ctx, `SELECT id FROM playlists WHERE owner_id = $1 AND name = $2 LIMIT 1`, profileID, "My Favorite Songs").Scan(&playlistID)
	if err == pgx.ErrNoRows {
		if err := pool.QueryRow(ctx, `
			INSERT INTO playlists (name, description, image_url, owner_id, is_public)
			VALUES ($1, $2, $3, $4, true) RETURNING id
		`, "My Favorite Songs", "Демо-плейлист LobStars", "/media/cover-images/7.jpg", profileID).Scan(&playlistID); err != nil {
			log.Fatalf("insert demo playlist: %v", err)
		}
	} else if err != nil {
		log.Fatalf("query demo playlist: %v", err)
	}

	for i := 0; i < 5 && i < len(trackIDs); i++ {
		_, _ = pool.Exec(ctx, `
			INSERT INTO playlist_tracks (playlist_id, track_id, position)
			VALUES ($1, $2, $3)
			ON CONFLICT (playlist_id, track_id) DO NOTHING
		`, playlistID, trackIDs[i], i)
	}
	log.Println("seeded demo playlist: My Favorite Songs (5 tracks)")
}
