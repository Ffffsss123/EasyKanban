package blob

import (
	"bytes"
	"context"
	"fmt"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

type R2Storage struct {
	client *s3.Client
}

func NewR2Storage(endpoint, accessKeyID, secretAccessKey string) (*R2Storage, error) {
	trimmedEndpoint := strings.TrimRight(strings.TrimSpace(endpoint), "/")
	if trimmedEndpoint == "" || strings.TrimSpace(accessKeyID) == "" || strings.TrimSpace(secretAccessKey) == "" {
		return nil, fmt.Errorf("r2 storage requires endpoint, access key id, and secret access key")
	}

	cfg, err := awsconfig.LoadDefaultConfig(
		context.Background(),
		awsconfig.WithRegion("auto"),
		awsconfig.WithCredentialsProvider(credentials.NewStaticCredentialsProvider(
			strings.TrimSpace(accessKeyID),
			strings.TrimSpace(secretAccessKey),
			"",
		)),
	)
	if err != nil {
		return nil, err
	}

	client := s3.NewFromConfig(cfg, func(options *s3.Options) {
		options.BaseEndpoint = aws.String(trimmedEndpoint)
	})

	return &R2Storage{
		client: client,
	}, nil
}

func (s *R2Storage) Upload(ctx context.Context, input UploadInput) error {
	if s == nil || s.client == nil {
		return ErrUnavailable
	}

	_, err := s.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(input.Bucket),
		Key:         aws.String(strings.TrimLeft(input.ObjectPath, "/")),
		Body:        bytes.NewReader(input.Data),
		ContentType: aws.String(fallbackContentType(input.ContentType)),
	})
	if err != nil {
		return err
	}
	return nil
}

func (s *R2Storage) Delete(ctx context.Context, bucket, objectPath string) error {
	if s == nil || s.client == nil {
		return ErrUnavailable
	}

	_, err := s.client.DeleteObject(ctx, &s3.DeleteObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String(strings.TrimLeft(objectPath, "/")),
	})
	if err != nil {
		return err
	}
	return nil
}

func fallbackContentType(value string) string {
	if strings.TrimSpace(value) == "" {
		return "application/octet-stream"
	}
	return value
}
