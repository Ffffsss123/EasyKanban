package blob

import (
	"context"
	"errors"
)

var ErrUnavailable = errors.New("blob storage unavailable")

type UploadInput struct {
	Bucket      string
	ObjectPath  string
	ContentType string
	Data        []byte
}

type Storage interface {
	Upload(context.Context, UploadInput) error
	Delete(context.Context, string, string) error
}

type NoopStorage struct{}

func (NoopStorage) Upload(context.Context, UploadInput) error {
	return ErrUnavailable
}

func (NoopStorage) Delete(context.Context, string, string) error {
	return ErrUnavailable
}
