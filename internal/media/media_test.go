package media

import (
	"bytes"
	"context"
	"image"
	"image/color"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/storage"
	"github.com/go-chi/chi/v5"
)

func makeTestPNG(w, h int, c color.RGBA) []byte {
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

func TestProcessBanner1200x400WebP(t *testing.T) {
	// Test both tall portrait and wide landscape inputs
	for _, tc := range []struct {
		name string
		w, h int
	}{
		{"portrait", 600, 900},
		{"landscape", 1600, 900},
		{"ultra-wide", 2400, 400},
	} {
		t.Run(tc.name, func(t *testing.T) {
			raw := makeTestPNG(tc.w, tc.h, color.RGBA{R: 29, G: 185, B: 84, A: 255})
			webpBytes, err := ProcessBanner(raw)
			if err != nil {
				t.Fatalf("ProcessBanner failed: %v", err)
			}
			if len(webpBytes) < 12 || string(webpBytes[0:4]) != "RIFF" || string(webpBytes[8:12]) != "WEBP" {
				t.Fatalf("expected valid RIFF/WEBP header, got %q", webpBytes[:min(12, len(webpBytes))])
			}
			decoded, format, err := DecodeImage(webpBytes)
			if err != nil {
				t.Fatalf("DecodeImage on output webp failed: %v", err)
			}
			if format != "webp" {
				t.Fatalf("expected format webp, got %s", format)
			}
			if decoded.Bounds().Dx() != BannerWidth || decoded.Bounds().Dy() != BannerHeight {
				t.Fatalf("expected %dx%d, got %dx%d", BannerWidth, BannerHeight, decoded.Bounds().Dx(), decoded.Bounds().Dy())
			}
		})
	}
}

func TestExtractAccentColors(t *testing.T) {
	img := image.NewRGBA(image.Rect(0, 0, 100, 100))
	for y := 0; y < 100; y++ {
		for x := 0; x < 100; x++ {
			img.SetRGBA(x, y, color.RGBA{R: 220, G: 40, B: 60, A: 255})
		}
	}
	primary, secondary := ExtractAccentColors(img)
	if !strings.HasPrefix(primary, "#") || len(primary) != 7 {
		t.Fatalf("invalid primary color: %s", primary)
	}
	if !strings.HasPrefix(secondary, "#") || len(secondary) != 7 {
		t.Fatalf("invalid secondary color: %s", secondary)
	}
	if primary != "#DC283C" {
		t.Fatalf("expected #DC283C, got %s", primary)
	}
}

func TestServeMediaRangeRequests(t *testing.T) {
	dir := t.TempDir()
	store, err := storage.NewLocalStorage(dir, "/media")
	if err != nil {
		t.Fatalf("NewLocalStorage: %v", err)
	}
	payload := []byte("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ")
	if _, err := store.Save(context.Background(), "songs/demo.mp3", payload); err != nil {
		t.Fatalf("Save: %v", err)
	}

	h := NewHandler(store)
	r := chi.NewRouter()
	r.Get("/media/*", h.ServeMedia)

	req := httptest.NewRequest(http.MethodGet, "/media/songs/demo.mp3", nil)
	req.Header.Set("Range", "bytes=0-9")
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)

	if rec.Code != http.StatusPartialContent {
		t.Fatalf("expected 206 Partial Content, got %d", rec.Code)
	}
	if rec.Body.String() != "0123456789" {
		t.Fatalf("expected bytes 0..9, got %q", rec.Body.String())
	}
	if cr := rec.Header().Get("Content-Range"); cr != "bytes 0-9/36" {
		t.Fatalf("unexpected Content-Range: %q", cr)
	}
	if ar := rec.Header().Get("Accept-Ranges"); ar != "bytes" {
		t.Fatalf("expected Accept-Ranges: bytes, got %q", ar)
	}

	// Missing file -> 404
	req404 := httptest.NewRequest(http.MethodGet, "/media/songs/missing.mp3", nil)
	rec404 := httptest.NewRecorder()
	r.ServeHTTP(rec404, req404)
	if rec404.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", rec404.Code)
	}
}
