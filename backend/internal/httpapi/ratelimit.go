package httpapi

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
)

type FixedWindowRateLimiter struct {
	mu           sync.Mutex
	limit        int
	window       time.Duration
	clients      map[string]rateLimitWindow
	requestCount uint64
}

type SlidingWindowRateLimiter struct {
	mu           sync.Mutex
	limit        int
	window       time.Duration
	clients      map[string][]time.Time
	requestCount uint64
}

type rateLimitWindow struct {
	count   int
	resetAt time.Time
}

type RedisFixedWindowRateLimiter struct {
	client redis.Scripter
	script *redis.Script
	limit  int
	window time.Duration
	prefix string
}

type RedisSlidingWindowRateLimiter struct {
	client   redis.Scripter
	script   *redis.Script
	limit    int
	window   time.Duration
	prefix   string
	sequence atomic.Uint64
}

// redisFixedWindowScript atomically increments one client/window key and sets
// the key expiry only when the window is first created. Returning both the
// current count and remaining TTL lets callers decide whether to reject the
// request and populate Retry-After without issuing a second Redis command.
//
// KEYS / ARGV meaning:
// - KEYS[1]: the Redis key for the client/window (string)
// - ARGV[1]: window duration in milliseconds (integer)
const redisFixedWindowScript = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
	redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
return {current, ttl}
`

// redisSlidingWindowScript stores recent request timestamps in a sorted set.
// It removes expired requests, counts the remaining rolling-window entries,
// and only records the current request when the count is below the limit. The
// whole check/update is atomic, so multiple API instances share one limiter.
//
// KEYS / ARGV meaning:
// - KEYS[1]: the Redis sorted-set key storing timestamps for the client/window (string)
// - ARGV[1]: now in milliseconds (integer)
// - ARGV[2]: window duration in milliseconds (integer)
// - ARGV[3]: limit (integer)
// - ARGV[4]: member (string, unique per request; used as the sorted-set member)
const redisSlidingWindowScript = `
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
local cutoff = now - window

redis.call("ZREMRANGEBYSCORE", KEYS[1], 0, cutoff)
local current = redis.call("ZCARD", KEYS[1])
if current >= limit then
	local oldest = redis.call("ZRANGE", KEYS[1], 0, 0, "WITHSCORES")
	local retry_after = window
	if oldest[2] then
		retry_after = math.max(1, tonumber(oldest[2]) + window - now)
	end
	return {0, retry_after}
end

redis.call("ZADD", KEYS[1], now, member)
redis.call("PEXPIRE", KEYS[1], window)
return {1, 0}
`

func NewFixedWindowRateLimiter(limit int, window time.Duration) *FixedWindowRateLimiter {
	if limit <= 0 || window <= 0 {
		return nil
	}
	return &FixedWindowRateLimiter{
		limit:   limit,
		window:  window,
		clients: map[string]rateLimitWindow{},
	}
}

func NewSlidingWindowRateLimiter(limit int, window time.Duration) *SlidingWindowRateLimiter {
	if limit <= 0 || window <= 0 {
		return nil
	}
	return &SlidingWindowRateLimiter{
		limit:   limit,
		window:  window,
		clients: map[string][]time.Time{},
	}
}

func NewRedisFixedWindowRateLimiter(client redis.Scripter, limit int, window time.Duration, prefix string) *RedisFixedWindowRateLimiter {
	if client == nil || limit <= 0 || window <= 0 {
		return nil
	}
	return &RedisFixedWindowRateLimiter{
		client: client,
		script: redis.NewScript(redisFixedWindowScript),
		limit:  limit,
		window: window,
		prefix: normalizeRateLimitPrefix(prefix),
	}
}

func NewRedisSlidingWindowRateLimiter(client redis.Scripter, limit int, window time.Duration, prefix string) *RedisSlidingWindowRateLimiter {
	if client == nil || limit <= 0 || window <= 0 {
		return nil
	}
	return &RedisSlidingWindowRateLimiter{
		client: client,
		script: redis.NewScript(redisSlidingWindowScript),
		limit:  limit,
		window: window,
		prefix: normalizeRateLimitPrefix(prefix),
	}
}

func (limiter *FixedWindowRateLimiter) Handler() gin.HandlerFunc {
	if limiter == nil {
		return func(c *gin.Context) { c.Next() }
	}

	return func(c *gin.Context) {
		allowed, retryAfter := limiter.allow(rateLimitKey(c))
		if !allowed {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error":               "rate limit exceeded",
				"retry_after_seconds": retryAfter,
			})
			return
		}
		c.Next()
	}
}

func (limiter *SlidingWindowRateLimiter) Handler() gin.HandlerFunc {
	if limiter == nil {
		return func(c *gin.Context) { c.Next() }
	}

	return func(c *gin.Context) {
		allowed, retryAfter := limiter.allow(rateLimitKey(c))
		if !allowed {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error":               "rate limit exceeded",
				"retry_after_seconds": retryAfter,
			})
			return
		}
		c.Next()
	}
}

func (limiter *RedisFixedWindowRateLimiter) Handler() gin.HandlerFunc {
	if limiter == nil {
		return func(c *gin.Context) { c.Next() }
	}

	return func(c *gin.Context) {
		allowed, retryAfter := limiter.allow(c.Request.Context(), rateLimitKey(c))
		if !allowed {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error":               "rate limit exceeded",
				"retry_after_seconds": retryAfter,
			})
			return
		}
		c.Next()
	}
}

func (limiter *RedisSlidingWindowRateLimiter) Handler() gin.HandlerFunc {
	if limiter == nil {
		return func(c *gin.Context) { c.Next() }
	}

	return func(c *gin.Context) {
		allowed, retryAfter := limiter.allow(c.Request.Context(), rateLimitKey(c))
		if !allowed {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error":               "rate limit exceeded",
				"retry_after_seconds": retryAfter,
			})
			return
		}
		c.Next()
	}
}

func (limiter *FixedWindowRateLimiter) allow(key string) (bool, int) {
	now := time.Now().UTC()

	limiter.mu.Lock()
	defer limiter.mu.Unlock()

	limiter.requestCount++
	if limiter.requestCount%256 == 0 {
		limiter.deleteExpiredClientsLocked(now)
	}

	window, ok := limiter.clients[key]
	if ok && !now.Before(window.resetAt) {
		delete(limiter.clients, key)
		ok = false
	}
	if !ok {
		limiter.clients[key] = rateLimitWindow{
			count:   1,
			resetAt: now.Add(limiter.window),
		}
		return true, 0
	}
	if window.count >= limiter.limit {
		retryAfter := max(int(time.Until(window.resetAt).Seconds()), 1)
		return false, retryAfter
	}

	window.count++
	limiter.clients[key] = window
	return true, 0
}

func (limiter *SlidingWindowRateLimiter) allow(key string) (bool, int) {
	now := time.Now().UTC()
	cutoff := now.Add(-limiter.window)

	limiter.mu.Lock()
	defer limiter.mu.Unlock()

	limiter.requestCount++
	if limiter.requestCount%256 == 0 {
		limiter.deleteExpiredClientsLocked(cutoff)
	}

	requests := activeSlidingWindowRequests(limiter.clients[key], cutoff)
	if len(requests) >= limiter.limit {
		limiter.clients[key] = requests
		return false, retryAfterSeconds(requests[0].Add(limiter.window).Sub(now))
	}

	requests = append(requests, now)
	limiter.clients[key] = requests
	return true, 0
}

func (limiter *RedisFixedWindowRateLimiter) allow(ctx context.Context, key string) (bool, int) {
	if limiter == nil {
		return true, 0
	}
	storageKey := rateLimitStorageKey(limiter.prefix, key)
	result, err := limiter.script.Run(ctx, limiter.client, []string{storageKey}, limiter.window.Milliseconds()).Slice()
	if err != nil {
		return false, 1
	}
	count, ttl, err := parseRedisRateLimitResult(result)
	if err != nil {
		return false, 1
	}
	if count <= int64(limiter.limit) {
		return true, 0
	}
	return false, retryAfterSeconds(ttl)
}

func (limiter *RedisSlidingWindowRateLimiter) allow(ctx context.Context, key string) (bool, int) {
	if limiter == nil {
		return true, 0
	}
	now := time.Now().UTC()
	storageKey := rateLimitStorageKey(limiter.prefix, key)
	member := fmt.Sprintf("%d:%d", now.UnixNano(), limiter.sequence.Add(1))
	result, err := limiter.script.Run(
		ctx,
		limiter.client,
		[]string{storageKey},
		now.UnixMilli(),
		limiter.window.Milliseconds(),
		limiter.limit,
		member,
	).Slice()
	if err != nil {
		return false, 1
	}
	allowed, retryAfter, err := parseRedisSlidingWindowResult(result)
	if err != nil {
		return false, 1
	}
	if allowed {
		return true, 0
	}
	return false, retryAfterSeconds(retryAfter)
}

func (limiter *FixedWindowRateLimiter) deleteExpiredClientsLocked(now time.Time) {
	for clientKey, window := range limiter.clients {
		if !now.Before(window.resetAt) {
			delete(limiter.clients, clientKey)
		}
	}
}

func (limiter *SlidingWindowRateLimiter) deleteExpiredClientsLocked(cutoff time.Time) {
	for clientKey, requests := range limiter.clients {
		active := activeSlidingWindowRequests(requests, cutoff)
		if len(active) == 0 {
			delete(limiter.clients, clientKey)
			continue
		}
		limiter.clients[clientKey] = active
	}
}

func activeSlidingWindowRequests(requests []time.Time, cutoff time.Time) []time.Time {
	firstActive := 0
	for firstActive < len(requests) && !requests[firstActive].After(cutoff) {
		firstActive++
	}
	return requests[firstActive:]
}

func parseRedisRateLimitResult(result []any) (int64, time.Duration, error) {
	if len(result) != 2 {
		return 0, 0, fmt.Errorf("unexpected redis rate limit result length %d", len(result))
	}
	count, ok := redisInteger(result[0])
	if !ok {
		return 0, 0, fmt.Errorf("unexpected redis rate limit count %T", result[0])
	}
	ttlMillis, ok := redisInteger(result[1])
	if !ok {
		return 0, 0, fmt.Errorf("unexpected redis rate limit ttl %T", result[1])
	}
	if ttlMillis < 0 {
		ttlMillis = 0
	}
	return count, time.Duration(ttlMillis) * time.Millisecond, nil
}

func parseRedisSlidingWindowResult(result []any) (bool, time.Duration, error) {
	if len(result) != 2 {
		return false, 0, fmt.Errorf("unexpected redis rate limit result length %d", len(result))
	}
	allowed, ok := redisInteger(result[0])
	if !ok {
		return false, 0, fmt.Errorf("unexpected redis rate limit allowed %T", result[0])
	}
	retryAfterMillis, ok := redisInteger(result[1])
	if !ok {
		return false, 0, fmt.Errorf("unexpected redis rate limit retry-after %T", result[1])
	}
	if retryAfterMillis < 0 {
		retryAfterMillis = 0
	}
	return allowed == 1, time.Duration(retryAfterMillis) * time.Millisecond, nil
}

func redisInteger(value any) (int64, bool) {
	switch typed := value.(type) {
	case int64:
		return typed, true
	case int:
		return int64(typed), true
	case int32:
		return int64(typed), true
	case uint64:
		if typed > uint64(^uint64(0)>>1) {
			return 0, false
		}
		return int64(typed), true
	default:
		return 0, false
	}
}

func retryAfterSeconds(ttl time.Duration) int {
	retryAfter := int((ttl + time.Second - 1) / time.Second)
	if retryAfter < 1 {
		return 1
	}
	return retryAfter
}

func rateLimitKey(c *gin.Context) string {
	if token := bearerToken(c.GetHeader("Authorization")); token != "" {
		return "token:" + token
	}
	if accessToken := strings.TrimSpace(c.Query("access_token")); accessToken != "" {
		return "token:" + accessToken
	}
	return "ip:" + c.ClientIP()
}

func rateLimitStorageKey(prefix, key string) string {
	sum := sha256.Sum256([]byte(key))
	return normalizeRateLimitPrefix(prefix) + ":ratelimit:" + hex.EncodeToString(sum[:])
}

func normalizeRateLimitPrefix(prefix string) string {
	prefix = strings.Trim(strings.TrimSpace(prefix), ":")
	if prefix == "" {
		return "kompleteflow:development"
	}
	return prefix
}
