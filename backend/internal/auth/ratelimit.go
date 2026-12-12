package auth

import (
	"sync"
	"time"
)

// RateLimiter allows at most max attempts per key within a sliding window.
type RateLimiter struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	hits   map[string][]time.Time
	now    func() time.Time
}

func NewRateLimiter(max int, window time.Duration) *RateLimiter {
	return &RateLimiter{max: max, window: window, hits: map[string][]time.Time{}, now: time.Now}
}

// Blocked reports whether key is currently over the limit without recording a hit.
func (l *RateLimiter) Blocked(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	cutoff := now.Add(-l.window)
	recent := l.pruneLocked(key, cutoff)
	l.hits[key] = recent
	return len(recent) >= l.max
}

// Allow records an attempt for key and reports whether it is permitted.
func (l *RateLimiter) Allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	cutoff := now.Add(-l.window)
	recent := l.pruneLocked(key, cutoff)
	if len(recent) >= l.max {
		l.hits[key] = recent
		return false
	}
	l.hits[key] = append(recent, now)
	l.cleanupLocked(cutoff)
	return true
}

// RecordFailure counts a failed attempt. Returns false if the key is already blocked.
func (l *RateLimiter) RecordFailure(key string) bool {
	return l.Allow(key)
}

func (l *RateLimiter) pruneLocked(key string, cutoff time.Time) []time.Time {
	recent := l.hits[key][:0]
	for _, t := range l.hits[key] {
		if t.After(cutoff) {
			recent = append(recent, t)
		}
	}
	return recent
}

func (l *RateLimiter) cleanupLocked(cutoff time.Time) {
	// Opportunistic cleanup so the map cannot grow without bound.
	if len(l.hits) > 10000 {
		for k, ts := range l.hits {
			if len(ts) == 0 || !ts[len(ts)-1].After(cutoff) {
				delete(l.hits, k)
			}
		}
	}
}
