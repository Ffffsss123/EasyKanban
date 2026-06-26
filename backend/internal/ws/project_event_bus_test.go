package ws

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/redis/go-redis/v9"
)

func TestLocalProjectEventBusPublishesOnlyToMatchingProject(t *testing.T) {
	eventBus := NewLocalProjectEventBus()
	t.Cleanup(func() { _ = eventBus.Close() })

	matching := eventBus.Subscribe("prj_1")
	unrelated := eventBus.Subscribe("prj_2")
	t.Cleanup(func() {
		eventBus.Unsubscribe("prj_1", matching)
		eventBus.Unsubscribe("prj_2", unrelated)
	})

	if err := eventBus.Publish(context.Background(), Event{Type: "item.updated", ProjectID: "prj_1"}); err != nil {
		t.Fatalf("publish: %v", err)
	}

	select {
	case event := <-matching.Events:
		if event.ProjectID != "prj_1" || event.Type != "item.updated" {
			t.Fatalf("unexpected event: %#v", event)
		}
	case <-time.After(time.Second):
		t.Fatal("expected matching project event")
	}

	select {
	case event := <-unrelated.Events:
		t.Fatalf("unexpected unrelated event: %#v", event)
	default:
	}
}

func TestLocalProjectEventBusUnsubscribeIsIdempotent(t *testing.T) {
	eventBus := NewLocalProjectEventBus()
	t.Cleanup(func() { _ = eventBus.Close() })

	subscriber := eventBus.Subscribe("prj_1")
	eventBus.Unsubscribe("prj_2", subscriber)

	select {
	case _, ok := <-subscriber.Events:
		if !ok {
			t.Fatal("wrong-project unsubscribe closed subscriber")
		}
	default:
	}

	eventBus.Unsubscribe("prj_1", subscriber)
	eventBus.Unsubscribe("prj_1", subscriber)

	select {
	case _, ok := <-subscriber.Events:
		if ok {
			t.Fatal("expected subscriber channel to be closed")
		}
	case <-time.After(time.Second):
		t.Fatal("expected subscriber channel close")
	}
}

func TestLocalProjectEventBusDropsForSlowSubscriber(t *testing.T) {
	eventBus := NewLocalProjectEventBus()
	t.Cleanup(func() { _ = eventBus.Close() })

	subscriber := eventBus.Subscribe("prj_1")
	t.Cleanup(func() { eventBus.Unsubscribe("prj_1", subscriber) })

	done := make(chan struct{})
	go func() {
		defer close(done)
		for i := 0; i < subscriberBufferSize+1; i++ {
			_ = eventBus.Publish(context.Background(), Event{Type: "item.updated", ProjectID: "prj_1"})
		}
	}()

	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("publish blocked on slow subscriber")
	}

	count := 0
	for {
		select {
		case <-subscriber.Events:
			count++
		default:
			if count != subscriberBufferSize {
				t.Fatalf("buffered events = %d, want %d", count, subscriberBufferSize)
			}
			return
		}
	}
}

func TestRedisProjectEventBusPublishesAcrossInstances(t *testing.T) {
	redisURL := os.Getenv("KOMPLETEFLOW_REDIS_TEST_URL")
	if redisURL == "" {
		t.Skip("KOMPLETEFLOW_REDIS_TEST_URL is not set")
	}

	options, err := redis.ParseURL(redisURL)
	if err != nil {
		t.Fatalf("parse redis url: %v", err)
	}
	clientA := redis.NewClient(options)
	t.Cleanup(func() { _ = clientA.Close() })
	clientB := redis.NewClient(options)
	t.Cleanup(func() { _ = clientB.Close() })

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := clientA.Ping(ctx).Err(); err != nil {
		t.Fatalf("ping redis: %v", err)
	}

	prefix := "kompleteflow:test:" + time.Now().UTC().Format("20060102150405.000000000")
	eventBusA := NewRedisProjectEventBus(clientA, prefix, nil)
	t.Cleanup(func() { _ = eventBusA.Close() })
	eventBusB := NewRedisProjectEventBus(clientB, prefix, nil)
	t.Cleanup(func() { _ = eventBusB.Close() })

	subscriber := eventBusB.Subscribe("prj_1")
	t.Cleanup(func() { eventBusB.Unsubscribe("prj_1", subscriber) })

	time.Sleep(100 * time.Millisecond)
	if err := eventBusA.Publish(context.Background(), Event{Type: "item.updated", ProjectID: "prj_1"}); err != nil {
		t.Fatalf("publish redis event: %v", err)
	}

	select {
	case event := <-subscriber.Events:
		if event.Type != "item.updated" || event.ProjectID != "prj_1" {
			t.Fatalf("unexpected redis event: %#v", event)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("expected redis fanout event")
	}
}
