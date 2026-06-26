package app

import (
	"context"
	"errors"
	"testing"
)

func TestRetryRepeatsRetryableErrors(t *testing.T) {
	retryableErr := errors.New("retryable")
	attempts := 0

	err := retry(context.Background(), retryPolicy{
		Attempts:    3,
		ShouldRetry: func(err error) bool { return errors.Is(err, retryableErr) },
	}, func() error {
		attempts++
		if attempts < 3 {
			return retryableErr
		}
		return nil
	})

	if err != nil {
		t.Fatalf("retry() error = %v, want nil", err)
	}
	if attempts != 3 {
		t.Fatalf("attempts = %d, want 3", attempts)
	}
}

func TestRetryStopsOnNonRetryableError(t *testing.T) {
	nonRetryableErr := errors.New("non-retryable")
	attempts := 0

	err := retry(context.Background(), retryPolicy{
		Attempts:    3,
		ShouldRetry: func(error) bool { return false },
	}, func() error {
		attempts++
		return nonRetryableErr
	})

	if !errors.Is(err, nonRetryableErr) {
		t.Fatalf("retry() error = %v, want %v", err, nonRetryableErr)
	}
	if attempts != 1 {
		t.Fatalf("attempts = %d, want 1", attempts)
	}
}
