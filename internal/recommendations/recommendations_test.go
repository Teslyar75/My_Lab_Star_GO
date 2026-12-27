package recommendations

import (
	"testing"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/google/uuid"
)

func TestRankRecommendations(t *testing.T) {
	t1 := tracks.Track{ID: uuid.New(), Title: "Heard 1", Artist: "FavArtist", PlayCount: 50}
	t2 := tracks.Track{ID: uuid.New(), Title: "Heard 2", Artist: "FavArtist", PlayCount: 40}
	t3 := tracks.Track{ID: uuid.New(), Title: "Unheard Fav", Artist: "FavArtist", PlayCount: 10}
	t4 := tracks.Track{ID: uuid.New(), Title: "Popular Other", Artist: "OtherArtist", PlayCount: 999}
	t5 := tracks.Track{ID: uuid.New(), Title: "Quiet Other", Artist: "OtherArtist", PlayCount: 5}

	history := []tracks.Track{t1, t2}
	catalog := []tracks.Track{t1, t2, t3, t4, t5}

	recs := RankRecommendations(history, catalog, 5)
	if len(recs) != 3 {
		t.Fatalf("expected 3 unheard tracks, got %d", len(recs))
	}
	if recs[0].ID != t3.ID {
		t.Fatalf("expected favorite artist's unheard track first, got %s", recs[0].Title)
	}
	if recs[1].ID != t4.ID {
		t.Fatalf("expected popular track second, got %s", recs[1].Title)
	}
}

func TestCacheTTL(t *testing.T) {
	now := time.Date(2026, 12, 27, 20, 0, 0, 0, time.UTC)
	c := NewCache(5 * time.Minute)
	c.now = func() time.Time { return now }

	uid := uuid.New()
	c.Set(uid, []tracks.Track{{ID: uuid.New(), Title: "Track A"}})

	got, ok := c.Get(uid)
	if !ok || len(got) != 1 {
		t.Fatalf("expected cache hit, got ok=%v len=%d", ok, len(got))
	}

	now = now.Add(6 * time.Minute)
	if _, ok := c.Get(uid); ok {
		t.Fatal("expected cache miss after 5-minute TTL")
	}
}
