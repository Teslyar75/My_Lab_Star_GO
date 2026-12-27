package storage

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"strings"
)

var ErrInvalidPath = errors.New("invalid storage path")

type LocalStorage struct {
	baseDir   string
	urlPrefix string
}

func NewLocalStorage(baseDir, urlPrefix string) (*LocalStorage, error) {
	abs, err := filepath.Abs(baseDir)
	if err != nil {
		return nil, fmt.Errorf("resolve media dir: %w", err)
	}
	if err := os.MkdirAll(abs, 0o755); err != nil {
		return nil, fmt.Errorf("create media dir: %w", err)
	}
	if urlPrefix == "" {
		urlPrefix = "/media"
	}
	return &LocalStorage{
		baseDir:   abs,
		urlPrefix: strings.TrimRight(urlPrefix, "/"),
	}, nil
}

func (s *LocalStorage) resolve(relPath string) (string, string, error) {
	clean := path.Clean("/" + strings.ReplaceAll(relPath, "\\", "/"))
	clean = strings.TrimPrefix(clean, "/")
	if clean == "" || clean == "." || strings.HasPrefix(clean, "..") {
		return "", "", ErrInvalidPath
	}
	full := filepath.Join(s.baseDir, filepath.FromSlash(clean))
	rel, err := filepath.Rel(s.baseDir, full)
	if err != nil || strings.HasPrefix(rel, "..") {
		return "", "", ErrInvalidPath
	}
	return full, clean, nil
}

func (s *LocalStorage) Save(_ context.Context, relPath string, data []byte) (string, error) {
	full, clean, err := s.resolve(relPath)
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
		return "", fmt.Errorf("mkdir: %w", err)
	}
	if err := os.WriteFile(full, data, 0o644); err != nil {
		return "", fmt.Errorf("write file: %w", err)
	}
	return s.PublicURL(clean), nil
}

func (s *LocalStorage) Open(_ context.Context, relPath string) (*FileInfo, error) {
	full, clean, err := s.resolve(relPath)
	if err != nil {
		return nil, err
	}
	f, err := os.Open(full)
	if err != nil {
		return nil, err
	}
	st, err := f.Stat()
	if err != nil {
		f.Close()
		return nil, err
	}
	if st.IsDir() {
		f.Close()
		return nil, os.ErrNotExist
	}
	return &FileInfo{
		Reader:  f,
		ModTime: st.ModTime(),
		Size:    st.Size(),
		Name:    path.Base(clean),
	}, nil
}

func (s *LocalStorage) Delete(_ context.Context, relPath string) error {
	trimmed := strings.TrimPrefix(relPath, s.urlPrefix+"/")
	full, _, err := s.resolve(trimmed)
	if err != nil {
		return err
	}
	if err := os.Remove(full); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}

func (s *LocalStorage) PublicURL(relPath string) string {
	clean := strings.TrimPrefix(path.Clean("/"+relPath), "/")
	return s.urlPrefix + "/" + clean
}
