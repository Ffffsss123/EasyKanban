package logging

import (
	"io"
	"log/slog"
	"os"
)

func New(level slog.Level) (*slog.Logger, io.Closer, error) {
	options := &slog.HandlerOptions{Level: level}
	terminalHandler := slog.NewTextHandler(os.Stderr, options)
	return slog.New(terminalHandler), noopCloser{}, nil
}

type noopCloser struct{}

func (noopCloser) Close() error { return nil }
