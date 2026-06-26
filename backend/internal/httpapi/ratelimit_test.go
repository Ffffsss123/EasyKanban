package httpapi

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/redis/go-redis/v9"
)

func TestFixedWindowRateLimiterExpiresCurrentKeyImmediately(t *testing.T) {
	limiter := NewFixedWindowRateLimiter(2, time.Minute)
	now := time.Now().UTC()
	limiter.clients["ip:stale"] = rateLimitWindow{
		count:   2,
		resetAt: now.Add(-time.Second),
	}

	allowed, retryAfter := limiter.allow("ip:stale")
	if !allowed {
		t.Fatalf("expected request to pass, retryAfter=%d", retryAfter)
	}

	window := limiter.clients["ip:stale"]
	if window.count != 1 {
		t.Fatalf("expected stale window to reset, got %+v", window)
	}
	if !window.resetAt.After(now) {
		t.Fatalf("expected resetAt to move forward, got %s", window.resetAt)
	}
}

func TestFixedWindowRateLimiterSweepsExpiredClientsPeriodically(t *testing.T) {
	limiter := NewFixedWindowRateLimiter(2, time.Minute)
	now := time.Now().UTC()
	limiter.requestCount = 255
	limiter.clients["ip:stale"] = rateLimitWindow{
		count:   1,
		resetAt: now.Add(-time.Second),
	}

	allowed, retryAfter := limiter.allow("ip:fresh")
	if !allowed {
		t.Fatalf("expected request to pass, retryAfter=%d", retryAfter)
	}
	if _, ok := limiter.clients["ip:stale"]; ok {
		t.Fatalf("expected stale client to be swept: %+v", limiter.clients)
	}
}

func TestSlidingWindowRateLimiterExpiresOldRequests(t *testing.T) {
	limiter := NewSlidingWindowRateLimiter(2, time.Minute)
	limiter.clients["ip:stale"] = []time.Time{
		time.Now().UTC().Add(-2 * time.Minute),
		time.Now().UTC().Add(-time.Second),
	}

	allowed, retryAfter := limiter.allow("ip:stale")
	if !allowed {
		t.Fatalf("expected request to pass, retryAfter=%d", retryAfter)
	}
	if requests := limiter.clients["ip:stale"]; len(requests) != 2 {
		t.Fatalf("active requests = %d, want 2", len(requests))
	}
}

func TestSlidingWindowRateLimiterRejectsWithinRollingWindow(t *testing.T) {
	limiter := NewSlidingWindowRateLimiter(2, time.Minute)

	if allowed, retryAfter := limiter.allow("ip:client"); !allowed || retryAfter != 0 {
		t.Fatalf("first allow = %v retryAfter=%d", allowed, retryAfter)
	}
	if allowed, retryAfter := limiter.allow("ip:client"); !allowed || retryAfter != 0 {
		t.Fatalf("second allow = %v retryAfter=%d", allowed, retryAfter)
	}
	if allowed, retryAfter := limiter.allow("ip:client"); allowed || retryAfter < 1 {
		t.Fatalf("third allow = %v retryAfter=%d", allowed, retryAfter)
	}
}

func TestRedisFixedWindowRateLimiterSharesCountsAcrossInstances(t *testing.T) {
	client := newFakeRateLimitRedis()
	first := NewRedisFixedWindowRateLimiter(client, 2, time.Minute, "kompleteflow:test")
	second := NewRedisFixedWindowRateLimiter(client, 2, time.Minute, "kompleteflow:test")

	if allowed, retryAfter := first.allow(context.Background(), "token:shared-secret"); !allowed || retryAfter != 0 {
		t.Fatalf("first allow = %v retryAfter=%d", allowed, retryAfter)
	}
	if allowed, retryAfter := second.allow(context.Background(), "token:shared-secret"); !allowed || retryAfter != 0 {
		t.Fatalf("second allow = %v retryAfter=%d", allowed, retryAfter)
	}
	if allowed, retryAfter := first.allow(context.Background(), "token:shared-secret"); allowed || retryAfter != 60 {
		t.Fatalf("third allow = %v retryAfter=%d", allowed, retryAfter)
	}
}

func TestRedisSlidingWindowRateLimiterSharesCountsAcrossInstances(t *testing.T) {
	client := newFakeRateLimitRedis()
	first := NewRedisSlidingWindowRateLimiter(client, 2, time.Minute, "kompleteflow:test")
	second := NewRedisSlidingWindowRateLimiter(client, 2, time.Minute, "kompleteflow:test")

	if allowed, retryAfter := first.allow(context.Background(), "token:shared-secret"); !allowed || retryAfter != 0 {
		t.Fatalf("first allow = %v retryAfter=%d", allowed, retryAfter)
	}
	if allowed, retryAfter := second.allow(context.Background(), "token:shared-secret"); !allowed || retryAfter != 0 {
		t.Fatalf("second allow = %v retryAfter=%d", allowed, retryAfter)
	}
	if allowed, retryAfter := first.allow(context.Background(), "token:shared-secret"); allowed || retryAfter < 1 {
		t.Fatalf("third allow = %v retryAfter=%d", allowed, retryAfter)
	}
}

func TestRedisFixedWindowRateLimiterHashesClientKeys(t *testing.T) {
	storageKey := rateLimitStorageKey("kompleteflow:test", "token:raw-access-token")
	if strings.Contains(storageKey, "raw-access-token") || strings.Contains(storageKey, "token:") {
		t.Fatalf("storage key leaks raw token: %q", storageKey)
	}
	if !strings.HasPrefix(storageKey, "kompleteflow:test:ratelimit:") {
		t.Fatalf("unexpected storage key prefix: %q", storageKey)
	}
}

func TestRedisFixedWindowRateLimiterWithRedis(t *testing.T) {
	redisURL := os.Getenv("KOMPLETEFLOW_REDIS_TEST_URL")
	if redisURL == "" {
		t.Skip("KOMPLETEFLOW_REDIS_TEST_URL is not set")
	}
	options, err := redis.ParseURL(redisURL)
	if err != nil {
		t.Fatalf("parse redis url: %v", err)
	}
	client := redis.NewClient(options)
	t.Cleanup(func() { _ = client.Close() })

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := client.Ping(ctx).Err(); err != nil {
		t.Fatalf("ping redis: %v", err)
	}

	prefix := "kompleteflow:test:" + time.Now().UTC().Format("20060102150405.000000000")
	limiterA := NewRedisFixedWindowRateLimiter(client, 1, time.Minute, prefix)
	limiterB := NewRedisFixedWindowRateLimiter(client, 1, time.Minute, prefix)

	if allowed, retryAfter := limiterA.allow(context.Background(), "ip:127.0.0.1"); !allowed || retryAfter != 0 {
		t.Fatalf("first allow = %v retryAfter=%d", allowed, retryAfter)
	}
	if allowed, retryAfter := limiterB.allow(context.Background(), "ip:127.0.0.1"); allowed || retryAfter < 1 {
		t.Fatalf("second allow = %v retryAfter=%d", allowed, retryAfter)
	}
}

func TestRedisSlidingWindowRateLimiterWithRedis(t *testing.T) {
	redisURL := os.Getenv("KOMPLETEFLOW_REDIS_TEST_URL")
	if redisURL == "" {
		t.Skip("KOMPLETEFLOW_REDIS_TEST_URL is not set")
	}
	options, err := redis.ParseURL(redisURL)
	if err != nil {
		t.Fatalf("parse redis url: %v", err)
	}
	client := redis.NewClient(options)
	t.Cleanup(func() { _ = client.Close() })

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := client.Ping(ctx).Err(); err != nil {
		t.Fatalf("ping redis: %v", err)
	}

	prefix := "kompleteflow:test:" + time.Now().UTC().Format("20060102150405.000000000")
	limiterA := NewRedisSlidingWindowRateLimiter(client, 1, time.Minute, prefix)
	limiterB := NewRedisSlidingWindowRateLimiter(client, 1, time.Minute, prefix)

	if allowed, retryAfter := limiterA.allow(context.Background(), "ip:127.0.0.1"); !allowed || retryAfter != 0 {
		t.Fatalf("first allow = %v retryAfter=%d", allowed, retryAfter)
	}
	if allowed, retryAfter := limiterB.allow(context.Background(), "ip:127.0.0.1"); allowed || retryAfter < 1 {
		t.Fatalf("second allow = %v retryAfter=%d", allowed, retryAfter)
	}
}

type fakeRateLimitRedis struct {
	mu     sync.Mutex
	counts map[string]int64
	zsets  map[string][]int64
	ttl    time.Duration
	keys   []string
}

func newFakeRateLimitRedis() *fakeRateLimitRedis {
	return &fakeRateLimitRedis{
		counts: map[string]int64{},
		zsets:  map[string][]int64{},
		ttl:    time.Minute,
	}
}

func (f *fakeRateLimitRedis) Eval(context.Context, string, []string, ...any) *redis.Cmd {
	return redis.NewCmdResult(nil, errors.New("unexpected Eval"))
}

func (f *fakeRateLimitRedis) EvalSha(_ context.Context, _ string, keys []string, args ...any) *redis.Cmd {
	if len(keys) != 1 {
		return redis.NewCmdResult(nil, errors.New("expected one redis key"))
	}
	f.mu.Lock()
	defer f.mu.Unlock()

	if len(args) >= 4 {
		return f.evalSlidingWindow(keys[0], args...)
	}

	window := time.Minute
	if len(args) > 0 {
		if millis, ok := redisInteger(args[0]); ok {
			window = time.Duration(millis) * time.Millisecond
		}
	}
	f.counts[keys[0]]++
	f.keys = append(f.keys, keys[0])
	return redis.NewCmdResult([]any{f.counts[keys[0]], window.Milliseconds()}, nil)
}

func (f *fakeRateLimitRedis) evalSlidingWindow(key string, args ...any) *redis.Cmd {
	nowMillis, ok := redisInteger(args[0])
	if !ok {
		return redis.NewCmdResult(nil, errors.New("expected now millis"))
	}
	windowMillis, ok := redisInteger(args[1])
	if !ok {
		return redis.NewCmdResult(nil, errors.New("expected window millis"))
	}
	limit, ok := redisInteger(args[2])
	if !ok {
		return redis.NewCmdResult(nil, errors.New("expected limit"))
	}

	cutoff := nowMillis - windowMillis
	active := f.zsets[key][:0]
	for _, timestamp := range f.zsets[key] {
		if timestamp > cutoff {
			active = append(active, timestamp)
		}
	}
	f.zsets[key] = active
	f.keys = append(f.keys, key)

	if int64(len(active)) >= limit {
		retryAfter := windowMillis
		if len(active) > 0 {
			retryAfter = active[0] + windowMillis - nowMillis
			if retryAfter < 1 {
				retryAfter = 1
			}
		}
		return redis.NewCmdResult([]any{int64(0), retryAfter}, nil)
	}

	f.zsets[key] = append(f.zsets[key], nowMillis)
	return redis.NewCmdResult([]any{int64(1), int64(0)}, nil)
}

func (f *fakeRateLimitRedis) EvalRO(context.Context, string, []string, ...any) *redis.Cmd {
	return redis.NewCmdResult(nil, errors.New("unexpected EvalRO"))
}

func (f *fakeRateLimitRedis) EvalShaRO(context.Context, string, []string, ...any) *redis.Cmd {
	return redis.NewCmdResult(nil, errors.New("unexpected EvalShaRO"))
}

func (f *fakeRateLimitRedis) ScriptExists(context.Context, ...string) *redis.BoolSliceCmd {
	return redis.NewBoolSliceResult(nil, errors.New("unexpected ScriptExists"))
}

func (f *fakeRateLimitRedis) ScriptLoad(context.Context, string) *redis.StringCmd {
	return redis.NewStringResult("", errors.New("unexpected ScriptLoad"))
}
