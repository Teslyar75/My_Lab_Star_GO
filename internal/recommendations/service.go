package recommendations

import (
	"context"
	"sort"
	"sync"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/tracks"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

const DefaultCacheTTL = 5 * time.Minute

type cacheEntry struct {
	tracks    []tracks.Track
	expiresAt time.Time
}

type Cache struct {
	mu      sync.RWMutex
	entries map[uuid.UUID]cacheEntry
	ttl     time.Duration
	now     func() time.Time
}

func NewCache(ttl time.Duration) *Cache {
	if ttl <= 0 {
		ttl = DefaultCacheTTL
	}
	return &Cache{
		entries: make(map[uuid.UUID]cacheEntry),
		ttl:     ttl,
		now:     time.Now,
	}
}

func (c *Cache) Get(userID uuid.UUID) ([]tracks.Track, bool) {
	c.mu.RLock()
	e, ok := c.entries[userID]
	c.mu.RUnlock()
	if !ok || c.now().After(e.expiresAt) {
		return nil, false
	}
	cp := make([]tracks.Track, len(e.tracks))
	copy(cp, e.tracks)
	return cp, true
}

func (c *Cache) Set(userID uuid.UUID, items []tracks.Track) {
	cp := make([]tracks.Track, len(items))
	copy(cp, items)
	c.mu.Lock()
	c.entries[userID] = cacheEntry{tracks: cp, expiresAt: c.now().Add(c.ttl)}
	c.mu.Unlock()
}

// RankRecommendations selects tracks from favorite artists (based on listening history)
// excluding tracks the user has already listened to, then fills up to limit with popular unheard tracks.
func RankRecommendations(history []tracks.Track, catalog []tracks.Track, limit int) []tracks.Track {
	if limit <= 0 {
		limit = 12
	}
	listened := make(map[uuid.UUID]struct{}, len(history))
	artistScore := make(map[string]int)
	for _, t := range history {
		listened[t.ID] = struct{}{}
		artistScore[t.Artist]++
	}

	candidates := make([]tracks.Track, 0, len(catalog))
	for _, t := range catalog {
		if _, seen := listened[t.ID]; seen {
			continue
		}
		candidates = append(candidates, t)
	}

	sort.SliceStable(candidates, func(i, j int) bool {
		si := artistScore[candidates[i].Artist]
		sj := artistScore[candidates[j].Artist]
		if si != sj {
			return si > sj
		}
		if candidates[i].PlayCount != candidates[j].PlayCount {
			return candidates[i].PlayCount > candidates[j].PlayCount
		}
		return candidates[i].CreatedAt.After(candidates[j].CreatedAt)
	})

	if len(candidates) > limit {
		candidates = candidates[:limit]
	}
	return candidates
}

type Service struct {
	pool  *pgxpool.Pool
	cache *Cache
}

func NewService(pool *pgxpool.Pool) *Service {
	return &Service{pool: pool, cache: NewCache(DefaultCacheTTL)}
}

func (s *Service) ForUser(ctx context.Context, profileID uuid.UUID, limit int) ([]tracks.Track, error) {
	if limit <= 0 || limit > 50 {
		limit = 12
	}
	if cached, ok := s.cache.Get(profileID); ok {
		if len(cached) > limit {
			return cached[:limit], nil
		}
		return cached, nil
	}

	histRows, err := s.pool.Query(ctx, `
		SELECT t.id, t.title, t.artist, t.album_id, t.duration, t.file_url, t.image_url, t.genre, t.play_count, t.jamendo_id, t.created_at
		FROM listening_history lh
		JOIN tracks t ON t.id = lh.track_id
		WHERE lh.user_id = $1
		ORDER BY lh.played_at DESC
		LIMIT 200
	`, profileID)
	if err != nil {
		return nil, err
	}
	defer histRows.Close()

	var history []tracks.Track
	for histRows.Next() {
		var t tracks.Track
		if err := histRows.Scan(&t.ID, &t.Title, &t.Artist, &t.AlbumID, &t.Duration, &t.FileURL, &t.ImageURL, &t.Genre, &t.PlayCount, &t.JamendoID, &t.CreatedAt); err != nil {
			return nil, err
		}
		history = append(history, t)
	}

	catRows, err := s.pool.Query(ctx, `
		SELECT id, title, artist, album_id, duration, file_url, image_url, genre, play_count, jamendo_id, created_at
		FROM tracks
		ORDER BY play_count DESC, created_at DESC
		LIMIT 300
	`)
	if err != nil {
		return nil, err
	}
	defer catRows.Close()

	var catalog []tracks.Track
	for catRows.Next() {
		var t tracks.Track
		if err := catRows.Scan(&t.ID, &t.Title, &t.Artist, &t.AlbumID, &t.Duration, &t.FileURL, &t.ImageURL, &t.Genre, &t.PlayCount, &t.JamendoID, &t.CreatedAt); err != nil {
			return nil, err
		}
		catalog = append(catalog, t)
	}

	recs := RankRecommendations(history, catalog, limit)
	s.cache.Set(profileID, recs)
	return recs, nil
}
