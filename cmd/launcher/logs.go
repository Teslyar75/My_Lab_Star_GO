package main

import (
	"regexp"
	"strings"
	"sync"
	"time"
)

var ansiRegex = regexp.MustCompile(`\x1b\[[0-9;]*[a-zA-Z]`)

type LogEntry struct {
	ID     int64  `json:"id"`
	Time   string `json:"time"`
	Source string `json:"source"`
	Text   string `json:"text"`
}

type LogStore struct {
	mu      sync.RWMutex
	maxSize int
	nextID  int64
	entries []LogEntry
}

func NewLogStore(maxSize int) *LogStore {
	if maxSize <= 0 {
		maxSize = 1500
	}
	return &LogStore{
		maxSize: maxSize,
		entries: make([]LogEntry, 0, maxSize),
	}
}

func (l *LogStore) Append(source, line string) {
	clean := strings.TrimRight(ansiRegex.ReplaceAllString(line, ""), "\r\n")
	if strings.TrimSpace(clean) == "" {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	l.nextID++
	entry := LogEntry{
		ID:     l.nextID,
		Time:   time.Now().Format("15:04:05"),
		Source: source,
		Text:   clean,
	}
	if len(l.entries) >= l.maxSize {
		drop := l.maxSize / 10
		if drop < 1 {
			drop = 1
		}
		copy(l.entries, l.entries[drop:])
		l.entries = l.entries[:len(l.entries)-drop]
	}
	l.entries = append(l.entries, entry)
}

func (l *LogStore) List(source string) []LogEntry {
	l.mu.RLock()
	defer l.mu.RUnlock()
	if source == "" || source == "all" {
		out := make([]LogEntry, len(l.entries))
		copy(out, l.entries)
		return out
	}
	out := make([]LogEntry, 0, len(l.entries)/2)
	for _, e := range l.entries {
		if e.Source == source {
			out = append(out, e)
		}
	}
	return out
}

func (l *LogStore) Clear(source string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if source == "" || source == "all" {
		l.entries = l.entries[:0]
		return
	}
	kept := l.entries[:0]
	for _, e := range l.entries {
		if e.Source != source {
			kept = append(kept, e)
		}
	}
	l.entries = kept
}
