package app

import (
	"context"
	"errors"
	"testing"
	"time"

	"kompleteflow/backend/internal/store"
	"kompleteflow/backend/internal/ws"
)

func TestWithWritePublishesQueuedEventsAfterCommit(t *testing.T) {
	projectEvents := &recordingProjectEventBus{}
	service := NewService(newTestStore(time.Now()), projectEvents)

	if err := service.withWriteStore(func(scoped *Service) {
		scoped.publishEvent(ws.Event{Type: "item.updated", ProjectID: "prj_1"})
	}); err != nil {
		t.Fatalf("withWriteStore: %v", err)
	}

	if len(projectEvents.events) != 1 {
		t.Fatalf("published events = %d, want 1", len(projectEvents.events))
	}
	if projectEvents.events[0].Type != "item.updated" || projectEvents.events[0].ProjectID != "prj_1" {
		t.Fatalf("unexpected event: %#v", projectEvents.events[0])
	}
}

func TestWithWriteDoesNotPublishQueuedEventsWhenCommitFails(t *testing.T) {
	projectEvents := &recordingProjectEventBus{}
	service := NewService(&commitFailStore{testStore: newTestStore(time.Now())}, projectEvents)

	err := service.withWriteStore(func(scoped *Service) {
		scoped.publishEvent(ws.Event{Type: "item.updated", ProjectID: "prj_1"})
	})
	if err == nil {
		t.Fatal("expected write failure")
	}
	if len(projectEvents.events) != 0 {
		t.Fatalf("published events after failed write = %d", len(projectEvents.events))
	}
}

type recordingProjectEventBus struct {
	events []ws.Event
}

func (b *recordingProjectEventBus) Subscribe(string) *ws.Subscriber {
	return &ws.Subscriber{Events: make(chan ws.Event)}
}

func (b *recordingProjectEventBus) Unsubscribe(string, *ws.Subscriber) {}

func (b *recordingProjectEventBus) Publish(_ context.Context, event ws.Event) error {
	b.events = append(b.events, event)
	return nil
}

func (b *recordingProjectEventBus) Close() error {
	return nil
}

type commitFailStore struct {
	*testStore
}

func (s *commitFailStore) WithWrite(fn func(store.RepositorySet)) error {
	fn(s)
	return errors.New("commit failed")
}
