package ws

import (
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
)

const (
	subscriberBufferSize = 8
	redisMessageBuffer   = 128
	redisRetryDelay      = time.Second
)

type Event struct {
	Type      string `json:"type"`
	ProjectID string `json:"project_id"`
	Payload   any    `json:"payload"`
}

type Subscriber struct {
	Events chan Event
}

// ProjectEventBus publishes project-scoped websocket events and creates
// subscriptions for clients connected to this API process.
type ProjectEventBus interface {
	Subscribe(projectID string) *Subscriber
	Unsubscribe(projectID string, subscriber *Subscriber)
	Publish(ctx context.Context, event Event) error
	Close() error
}

// inProcessProjectFanout only knows about websocket clients connected to this
// process. RedisProjectEventBus uses it after receiving cross-process events.
type inProcessProjectFanout struct {
	mu          sync.RWMutex
	subscribers map[string]map[*Subscriber]struct{}
}

func NewLocalProjectEventBus() ProjectEventBus {
	return newInProcessProjectFanout()
}

func newInProcessProjectFanout() *inProcessProjectFanout {
	return &inProcessProjectFanout{
		subscribers: map[string]map[*Subscriber]struct{}{},
	}
}

func (f *inProcessProjectFanout) Subscribe(projectID string) *Subscriber {
	f.mu.Lock()
	defer f.mu.Unlock()

	subscriber := &Subscriber{Events: make(chan Event, subscriberBufferSize)}
	if _, ok := f.subscribers[projectID]; !ok {
		f.subscribers[projectID] = map[*Subscriber]struct{}{}
	}
	f.subscribers[projectID][subscriber] = struct{}{}
	return subscriber
}

func (f *inProcessProjectFanout) Unsubscribe(projectID string, subscriber *Subscriber) {
	if subscriber == nil {
		return
	}

	f.mu.Lock()
	defer f.mu.Unlock()

	listeners, ok := f.subscribers[projectID]
	if !ok {
		return
	}
	if _, ok := listeners[subscriber]; !ok {
		return
	}
	delete(listeners, subscriber)
	if len(listeners) == 0 {
		delete(f.subscribers, projectID)
	}
	close(subscriber.Events)
}

func (f *inProcessProjectFanout) Publish(_ context.Context, event Event) error {
	f.deliver(event)
	return nil
}

func (f *inProcessProjectFanout) Close() error {
	f.mu.Lock()
	defer f.mu.Unlock()

	for projectID, listeners := range f.subscribers {
		for subscriber := range listeners {
			close(subscriber.Events)
		}
		delete(f.subscribers, projectID)
	}
	return nil
}

func (f *inProcessProjectFanout) deliver(event Event) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	for subscriber := range f.subscribers[event.ProjectID] {
		select {
		case subscriber.Events <- event:
		default:
		}
	}
}

type RedisProjectEventBus struct {
	fanout  *inProcessProjectFanout
	client  redis.UniversalClient
	prefix  string
	logger  *slog.Logger
	ctx     context.Context
	cancel  context.CancelFunc
	done    chan struct{}
	once    sync.Once
	started sync.Once
}

func NewRedisProjectEventBus(client redis.UniversalClient, prefix string, logger *slog.Logger) *RedisProjectEventBus {
	if logger == nil {
		logger = slog.Default()
	}
	ctx, cancel := context.WithCancel(context.Background())
	eventBus := &RedisProjectEventBus{
		fanout: newInProcessProjectFanout(),
		client: client,
		prefix: normalizePrefix(prefix),
		logger: logger.With("component", "ws.redis_project_event_bus"),
		ctx:    ctx,
		cancel: cancel,
		done:   make(chan struct{}),
	}
	eventBus.start()
	return eventBus
}

func (b *RedisProjectEventBus) Subscribe(projectID string) *Subscriber {
	return b.fanout.Subscribe(projectID)
}

func (b *RedisProjectEventBus) Unsubscribe(projectID string, subscriber *Subscriber) {
	b.fanout.Unsubscribe(projectID, subscriber)
}

func (b *RedisProjectEventBus) Publish(ctx context.Context, event Event) error {
	payload, err := json.Marshal(event)
	if err != nil {
		return err
	}
	return b.client.Publish(ctx, b.projectChannel(event.ProjectID), payload).Err()
}

func (b *RedisProjectEventBus) Close() error {
	b.once.Do(func() {
		b.cancel()
		<-b.done
		_ = b.fanout.Close()
	})
	return nil
}

func (b *RedisProjectEventBus) start() {
	b.started.Do(func() {
		go b.run()
	})
}

func (b *RedisProjectEventBus) run() {
	defer close(b.done)

	for {
		// Redis Pub/Sub subscriptions are connection-bound, so a Redis restart or
		// network drop requires opening a fresh subscription before forwarding resumes.
		err := b.subscribeAndForwardRedisEvents()
		if b.ctx.Err() != nil {
			return
		}
		if err != nil {
			b.logger.Warn("redis pubsub forwarding stopped", "error", err)
		}
		select {
		case <-time.After(redisRetryDelay):
		case <-b.ctx.Done():
			return
		}
	}
}

func (b *RedisProjectEventBus) subscribeAndForwardRedisEvents() error {
	pubsub, err := b.subscribeToProjectChannels()
	if err != nil {
		return err
	}
	defer pubsub.Close()

	b.forwardRedisMessages(pubsub.Channel(redis.WithChannelSize(redisMessageBuffer)))
	return nil
}

func (b *RedisProjectEventBus) subscribeToProjectChannels() (*redis.PubSub, error) {
	pubsub := b.client.PSubscribe(b.ctx, b.projectChannelPattern())

	if _, err := pubsub.Receive(b.ctx); err != nil {
		_ = pubsub.Close()
		return nil, err
	}
	return pubsub, nil
}

func (b *RedisProjectEventBus) forwardRedisMessages(messages <-chan *redis.Message) {
	for {
		select {
		case message, ok := <-messages:
			if !ok {
				return
			}
			b.deliverRedisMessage(message)
		case <-b.ctx.Done():
			return
		}
	}
}

func (b *RedisProjectEventBus) deliverRedisMessage(message *redis.Message) {
	var event Event
	if err := json.Unmarshal([]byte(message.Payload), &event); err != nil {
		b.logger.Warn("drop invalid websocket event payload", "error", err)
		return
	}
	if strings.TrimSpace(event.ProjectID) == "" {
		b.logger.Warn("drop websocket event without project id", "channel", message.Channel)
		return
	}
	b.fanout.deliver(event)
}

func (b *RedisProjectEventBus) projectChannel(projectID string) string {
	return b.prefix + ":ws:projects:" + projectID
}

func (b *RedisProjectEventBus) projectChannelPattern() string {
	return b.prefix + ":ws:projects:*"
}

func normalizePrefix(prefix string) string {
	prefix = strings.TrimSpace(prefix)
	prefix = strings.Trim(prefix, ":")
	if prefix == "" {
		return "kompleteflow:development"
	}
	return prefix
}
