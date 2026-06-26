package app

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

var postgresDeadlockRetryPolicy = retryPolicy{
	Attempts: 3,
	Delay: func(attempt int) time.Duration {
		return time.Duration(attempt+1) * 25 * time.Millisecond
	},
	ShouldRetry: isPostgresDeadlock,
}

type retryPolicy struct {
	Attempts    int
	Delay       func(attempt int) time.Duration
	ShouldRetry func(error) bool
}

func retry(ctx context.Context, policy retryPolicy, fn func() error) error {
	attempts := policy.Attempts
	if attempts <= 0 {
		attempts = 1
	}

	var err error
	for attempt := range attempts {
		err = fn()
		if policy.ShouldRetry == nil || !policy.ShouldRetry(err) {
			return err
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if attempt == attempts-1 {
			break
		}
		delay := time.Duration(0)
		if policy.Delay != nil {
			delay = policy.Delay(attempt)
		}
		if delay <= 0 {
			continue
		}
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
	}
	return err
}

func isPostgresDeadlock(err error) bool {
	if err == nil {
		return false
	}
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "40P01"
}
