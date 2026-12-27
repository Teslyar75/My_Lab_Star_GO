package storage

import (
	"context"
	"io"
	"time"
)

// FileInfo describes a stored media object for Range-capable streaming.
type FileInfo struct {
	Reader  io.ReadSeekCloser
	ModTime time.Time
	Size    int64
	Name    string
}

// Storage abstracts media persistence so local disk can be swapped for S3 later.
type Storage interface {
	Save(ctx context.Context, relPath string, data []byte) (string, error)
	Open(ctx context.Context, relPath string) (*FileInfo, error)
	Delete(ctx context.Context, relPath string) error
	PublicURL(relPath string) string
}
