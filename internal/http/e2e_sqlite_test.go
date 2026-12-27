package apphttp

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/albums"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/auth"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"github.com/Teslyar75/My_Lab_Star_GO/internal/db"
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

func doJSON(t *testing.T, router http.Handler, method, path, token string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var rdr io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal body: %v", err)
		}
		rdr = bytes.NewReader(b)
	}
	req := httptest.NewRequest(method, path, rdr)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	return rec
}

func makePNGBytes(w, h int, c color.RGBA) []byte {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.SetRGBA(x, y, c)
		}
	}
	var buf bytes.Buffer
	_ = png.Encode(&buf, img)
	return buf.Bytes()
}

func TestEndToEndSQLite(t *testing.T) {
	tmpDir := t.TempDir()
	dbPath := filepath.Join(tmpDir, "test_lobstars.db")
	mediaDir := filepath.Join(tmpDir, "media")
	webDist := filepath.Join(tmpDir, "webdist")
	if err := os.MkdirAll(webDist, 0o755); err != nil {
		t.Fatalf("mkdir webdist: %v", err)
	}
	if err := os.WriteFile(filepath.Join(webDist, "index.html"), []byte("<!doctype html><title>LobStars SPA</title>"), 0o644); err != nil {
		t.Fatalf("write index.html: %v", err)
	}

	cfg := &config.Config{
		Port:          "8080",
		Env:           "test",
		CORSOrigins:   []string{"http://localhost:5173"},
		DBDriver:      db.DriverSQLite,
		SQLitePath:    dbPath,
		MediaDir:      mediaDir,
		WebDistDir:    webDist,
		JWTSecret:     "e2e-sqlite-secret",
		JWTAccessTTL:  30 * time.Minute,
		JWTRefreshTTL: 24 * time.Hour,
		AdminEmails: map[string]struct{}{
			"admin@example.com": {},
		},
	}

	ctx := context.Background()
	database, err := db.Connect(ctx, cfg)
	if err != nil {
		t.Fatalf("db.Connect(sqlite): %v", err)
	}
	defer database.Close()

	if err := db.Migrate(ctx, database); err != nil {
		t.Fatalf("db.Migrate(sqlite): %v", err)
	}

	store, err := storage.NewLocalStorage(mediaDir, "/media")
	if err != nil {
		t.Fatalf("NewLocalStorage: %v", err)
	}

	jwtMgr := auth.NewJWTManager(cfg.JWTSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL)
	authSvc := auth.NewService(database, jwtMgr, cfg)
	oauthH := auth.NewOAuthHandler(authSvc, cfg)
	recSvc := recommendations.NewService(database)

	router := NewRouter(cfg, jwtMgr, Handlers{
		Auth:            auth.NewHandler(authSvc, oauthH),
		Users:           users.NewHandler(database),
		Tracks:          tracks.NewHandler(database),
		Albums:          albums.NewHandler(database),
		Playlists:       playlists.NewHandler(database),
		Library:         library.NewHandler(database),
		Player:          player.NewHandler(database),
		Search:          search.NewHandler(database),
		Recommendations: recommendations.NewHandler(recSvc),
		Skins:           skins.NewHandler(database, store),
		Jamendo:         jamendo.NewHandler(database, store, ""),
		Media:           media.NewHandler(store),
	})

	// 1. Health & optional SPA fallback
	rec := doJSON(t, router, http.MethodGet, "/health", "", nil)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "sqlite") {
		t.Fatalf("expected 200 with sqlite in /health, got %d: %s", rec.Code, rec.Body.String())
	}
	spaRec := doJSON(t, router, http.MethodGet, "/library/playlists", "", nil)
	if spaRec.Code != http.StatusOK || !strings.Contains(spaRec.Body.String(), "LobStars SPA") {
		t.Fatalf("expected SPA index.html fallback, got %d: %s", spaRec.Code, spaRec.Body.String())
	}

	// 2. Register & Login
	regRec := doJSON(t, router, http.MethodPost, "/api/auth/register", "", map[string]string{
		"email":    "admin@example.com",
		"password": "password123",
		"username": "Sergey",
	})
	if regRec.Code != http.StatusCreated {
		t.Fatalf("register failed: %d %s", regRec.Code, regRec.Body.String())
	}

	loginRec := doJSON(t, router, http.MethodPost, "/api/auth/login", "", map[string]string{
		"email":    "admin@example.com",
		"password": "password123",
	})
	if loginRec.Code != http.StatusOK {
		t.Fatalf("login failed: %d %s", loginRec.Code, loginRec.Body.String())
	}
	var authResp auth.AuthResponse
	if err := json.Unmarshal(loginRec.Body.Bytes(), &authResp); err != nil {
		t.Fatalf("decode login response: %v", err)
	}
	token := authResp.Tokens.AccessToken
	if !authResp.User.IsAdmin {
		t.Fatal("expected admin@example.com to have is_admin=true")
	}

	// 3. List all 15 preset themes
	presetsRec := doJSON(t, router, http.MethodGet, "/api/skins/presets", token, nil)
	if presetsRec.Code != http.StatusOK {
		t.Fatalf("list presets failed: %d %s", presetsRec.Code, presetsRec.Body.String())
	}
	var presetSkins []skins.Skin
	if err := json.Unmarshal(presetsRec.Body.Bytes(), &presetSkins); err != nil {
		t.Fatalf("decode presets: %v", err)
	}
	if len(presetSkins) != 15 {
		t.Fatalf("expected 15 preset themes in SQLite, got %d", len(presetSkins))
	}

	var standardSkin, neonSkin skins.Skin
	for _, s := range presetSkins {
		if s.Name == "Стандартный" {
			standardSkin = s
		}
		if s.Name == "Неоновая Ночь" {
			neonSkin = s
		}
	}
	if standardSkin.ID.String() == "00000000-0000-0000-0000-000000000000" || neonSkin.ID.String() == "00000000-0000-0000-0000-000000000000" {
		t.Fatal("missing expected preset skins 'Стандартный' or 'Неоновая Ночь'")
	}

	// 4. Activate 'Неоновая Ночь'
	actRec := doJSON(t, router, http.MethodPost, "/api/skins/"+neonSkin.ID.String()+"/activate", token, nil)
	if actRec.Code != http.StatusOK {
		t.Fatalf("activate skin failed: %d %s", actRec.Code, actRec.Body.String())
	}
	activeRec := doJSON(t, router, http.MethodGet, "/api/skins/active", token, nil)
	var activeSkin skins.Skin
	_ = json.Unmarshal(activeRec.Body.Bytes(), &activeSkin)
	if activeSkin.ID != neonSkin.ID {
		t.Fatalf("expected active skin %s, got %s", neonSkin.ID, activeSkin.ID)
	}

	// 5. Upload & reset banner on 'Стандартный' -> 200 OK (editable for all themes)
	uploadBanner := func(skinID, slot string) *httptest.ResponseRecorder {
		var body bytes.Buffer
		mw := multipart.NewWriter(&body)
		fw, _ := mw.CreateFormFile("file", "banner.png")
		_, _ = fw.Write(makePNGBytes(800, 600, color.RGBA{R: 0, G: 200, B: 255, A: 255}))
		_ = mw.Close()

		req := httptest.NewRequest(http.MethodPost, "/api/skins/"+skinID+"/banners/"+slot, &body)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		return w
	}

	stdUpload := uploadBanner(standardSkin.ID.String(), "home")
	if stdUpload.Code != http.StatusOK {
		t.Fatalf("expected 200 editing 'Стандартный' banner, got %d: %s", stdUpload.Code, stdUpload.Body.String())
	}
	stdReset := doJSON(t, router, http.MethodDelete, "/api/skins/"+standardSkin.ID.String()+"/banners/home", token, nil)
	if stdReset.Code != http.StatusOK {
		t.Fatalf("expected 200 resetting 'Стандартный' banner, got %d", stdReset.Code)
	}

	// 6. Upload custom banner to 'Неоновая Ночь' -> 200 + valid WebP served at /media/...
	upRec := uploadBanner(neonSkin.ID.String(), "home")
	if upRec.Code != http.StatusOK {
		t.Fatalf("upload banner failed: %d %s", upRec.Code, upRec.Body.String())
	}
	var updatedSkin skins.Skin
	_ = json.Unmarshal(upRec.Body.Bytes(), &updatedSkin)
	customURL := updatedSkin.Banners["home"]
	if !strings.HasPrefix(customURL, "/media/user_banners/") || !strings.HasSuffix(customURL, ".webp") {
		t.Fatalf("unexpected custom banner url: %q", customURL)
	}
	mediaRec := doJSON(t, router, http.MethodGet, customURL, "", nil)
	if mediaRec.Code != http.StatusOK || !bytes.HasPrefix(mediaRec.Body.Bytes(), []byte("RIFF")) {
		t.Fatalf("expected valid WebP at %s, got status %d", customURL, mediaRec.Code)
	}

	// Reset banner
	resetRec := doJSON(t, router, http.MethodDelete, "/api/skins/"+neonSkin.ID.String()+"/banners/home", token, nil)
	if resetRec.Code != http.StatusOK {
		t.Fatalf("reset banner failed: %d %s", resetRec.Code, resetRec.Body.String())
	}
	var resetSkin skins.Skin
	_ = json.Unmarshal(resetRec.Body.Bytes(), &resetSkin)
	if resetSkin.Banners["home"] != "/skins/neon/home.webp" {
		t.Fatalf("expected restored preset banner /skins/neon/home.webp, got %q", resetSkin.Banners["home"])
	}

	// 7. Create tracks (admin) & search
	createTrack := func(title, artist, genre string) tracks.Track {
		r := doJSON(t, router, http.MethodPost, "/api/songs", token, map[string]any{
			"title":    title,
			"artist":   artist,
			"duration": 180,
			"file_url": "/media/songs/demo.mp3",
			"genre":    genre,
		})
		if r.Code != http.StatusCreated {
			t.Fatalf("create track %s failed: %d %s", title, r.Code, r.Body.String())
		}
		var tr tracks.Track
		_ = json.Unmarshal(r.Body.Bytes(), &tr)
		return tr
	}
	tr1 := createTrack("Cyber Dawn", "Synth Master", "Synthwave")
	tr2 := createTrack("Cyber Sunset", "Synth Master", "Synthwave")
	_ = createTrack("Quiet Piano", "Ambient Solo", "Ambient")

	searchRec := doJSON(t, router, http.MethodGet, "/api/search?q=cyber", token, nil)
	if searchRec.Code != http.StatusOK || !strings.Contains(searchRec.Body.String(), "Cyber Dawn") {
		t.Fatalf("search failed: %d %s", searchRec.Code, searchRec.Body.String())
	}

	// 8. Like track & verify server-side library sync
	likeRec := doJSON(t, router, http.MethodPost, "/api/library/likes/"+tr1.ID.String(), token, nil)
	if likeRec.Code != http.StatusCreated {
		t.Fatalf("like track failed: %d %s", likeRec.Code, likeRec.Body.String())
	}
	likesRec := doJSON(t, router, http.MethodGet, "/api/library/likes", token, nil)
	var liked []tracks.Track
	_ = json.Unmarshal(likesRec.Body.Bytes(), &liked)
	if len(liked) != 1 || liked[0].ID != tr1.ID {
		t.Fatalf("expected 1 liked track (%s), got %+v", tr1.ID, liked)
	}

	// 9. Create playlist & add track
	plRec := doJSON(t, router, http.MethodPost, "/api/playlists", token, map[string]any{
		"name":        "Night Drive",
		"description": "SQLite test playlist",
		"is_public":   true,
	})
	if plRec.Code != http.StatusCreated {
		t.Fatalf("create playlist failed: %d %s", plRec.Code, plRec.Body.String())
	}
	var pl playlists.Playlist
	_ = json.Unmarshal(plRec.Body.Bytes(), &pl)

	addRec := doJSON(t, router, http.MethodPost, "/api/playlists/"+pl.ID.String()+"/tracks", token, map[string]string{
		"track_id": tr1.ID.String(),
	})
	if addRec.Code != http.StatusCreated {
		t.Fatalf("add track to playlist failed: %d %s", addRec.Code, addRec.Body.String())
	}
	getPlRec := doJSON(t, router, http.MethodGet, "/api/playlists/"+pl.ID.String(), token, nil)
	var fetchedPl playlists.Playlist
	_ = json.Unmarshal(getPlRec.Body.Bytes(), &fetchedPl)
	if len(fetchedPl.Tracks) != 1 || fetchedPl.Tracks[0].ID != tr1.ID {
		t.Fatalf("expected 1 track in playlist, got %+v", fetchedPl.Tracks)
	}

	// 10. Record play history & verify recommendations
	playRec := doJSON(t, router, http.MethodPost, "/api/player/play", token, map[string]string{
		"track_id": tr1.ID.String(),
	})
	if playRec.Code != http.StatusCreated {
		t.Fatalf("record play failed: %d %s", playRec.Code, playRec.Body.String())
	}
	histRec := doJSON(t, router, http.MethodGet, "/api/player/history", token, nil)
	var history []player.HistoryItem
	_ = json.Unmarshal(histRec.Body.Bytes(), &history)
	if len(history) != 1 || history[0].Track.ID != tr1.ID {
		t.Fatalf("expected 1 history item for tr1, got %+v", history)
	}

	recsRec := doJSON(t, router, http.MethodGet, "/api/recommendations", token, nil)
	if recsRec.Code != http.StatusOK {
		t.Fatalf("recommendations failed: %d %s", recsRec.Code, recsRec.Body.String())
	}
	var recs []tracks.Track
	_ = json.Unmarshal(recsRec.Body.Bytes(), &recs)
	if len(recs) < 1 || recs[0].ID != tr2.ID {
		t.Fatalf("expected unheard track tr2 (%s) from favorite artist ranked first, got %+v", tr2.ID, recs)
	}
}
