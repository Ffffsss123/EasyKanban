package main

import (
	"context"
	"log/slog"
	"os"
	"time"

	"kompleteflow/backend/internal/app"
	"kompleteflow/backend/internal/blob"
	"kompleteflow/backend/internal/config"
	"kompleteflow/backend/internal/httpapi"
	"kompleteflow/backend/internal/identity"
	"kompleteflow/backend/internal/logging"
	"kompleteflow/backend/internal/mailer"
	"kompleteflow/backend/internal/push"
	"kompleteflow/backend/internal/store"
	"kompleteflow/backend/internal/ws"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

func main() {
	if err := config.LoadLocalEnv(); err != nil {
		slog.Error("load local env", "error", err)
		os.Exit(1)
	}
	cfg, err := config.Load()
	if err != nil {
		slog.Error("load config", "error", err)
		os.Exit(1)
	}
	baseLogger, closer, err := logging.New(cfg.Logging.Level)
	if err != nil {
		slog.Error("build logger", "error", err)
		os.Exit(1)
	}
	defer closer.Close()
	logger := baseLogger.With("component", "api")
	slog.SetDefault(logger)

	redisClient, err := buildRedisClient(cfg)
	if err != nil {
		logger.Error("build redis client", "error", err)
		os.Exit(1)
	}
	if redisClient != nil {
		defer redisClient.Close()
	}
	projectEvents := buildProjectEventBus(cfg, redisClient, logger)
	defer projectEvents.Close()

	persistence, err := buildStore(cfg)
	if err != nil {
		logger.Error("build store", "error", err)
		os.Exit(1)
	}
	defer persistence.Close()
	blobStorage, err := buildBlobStorage(cfg)
	if err != nil {
		logger.Error("build blob storage", "error", err)
		os.Exit(1)
	}

	service := app.NewService(
		persistence,
		projectEvents,
		app.WithBlobStorage(blobStorage),
		app.WithAttachmentBucket(cfg.Attachments.Bucket),
		app.WithAttachmentPublicBaseURL(cfg.Attachments.PublicBaseURL),
		app.WithMailer(buildMailer(cfg)),
		app.WithMailFromAddress(cfg.Resend.FromAddress),
		app.WithPushSender(buildPushSender(cfg)),
		app.WithIdentityProvider(identity.NewClerkProvider(cfg.Clerk.SecretKey)),
		app.WithSelfServeCompanyCreation(cfg.Server.AllowSelfServeCompanies),
		app.WithLogger(logger),
	)
	router := httpapi.NewRouter(service, projectEvents, httpapi.RouterOptions{
		RateLimitRequests:  cfg.HTTP.RateLimit.Requests,
		RateLimitWindow:    cfg.HTTP.RateLimit.Window,
		RateLimit:          buildRateLimitHandler(cfg, redisClient),
		AvatarMaxBytes:     cfg.HTTP.AvatarMaxBytes,
		AttachmentMaxBytes: cfg.HTTP.AttachmentMaxBytes,
		CORSAllowedOrigins: cfg.HTTP.CORSAllowedOrigins,
		ExposeDocs:         cfg.Environment.Name != "production",
		ExposeDocsSet:      true,
		Logger:             logger,
	})

	logger.Info("api listening", "addr", cfg.Server.Addr, "store", "postgres")
	if err := router.Run(cfg.Server.Addr); err != nil {
		logger.Error("run server", "error", err)
		os.Exit(1)
	}
}

func buildStore(cfg config.Config) (store.Store, error) {
	poolConfig, err := pgxpool.ParseConfig(cfg.Database.ConnString())
	if err != nil {
		return nil, err
	}
	poolConfig.MaxConns = cfg.Database.MaxConns
	poolConfig.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec

	pool, err := pgxpool.NewWithConfig(context.Background(), poolConfig)
	if err != nil {
		return nil, err
	}
	if err := pool.Ping(context.Background()); err != nil {
		pool.Close()
		return nil, err
	}
	return store.NewPostgresStoreWithTx(pool, nil), nil
}

func buildRedisClient(cfg config.Config) (redis.UniversalClient, error) {
	if !cfg.Redis.Enabled() {
		return nil, nil
	}
	options, err := redis.ParseURL(cfg.Redis.URL)
	if err != nil {
		return nil, err
	}
	client := redis.NewClient(options)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := client.Ping(ctx).Err(); err != nil {
		_ = client.Close()
		return nil, err
	}
	return client, nil
}

func buildProjectEventBus(cfg config.Config, redisClient redis.UniversalClient, logger *slog.Logger) ws.ProjectEventBus {
	if redisClient != nil {
		return ws.NewRedisProjectEventBus(redisClient, cfg.Redis.KeyPrefix, logger)
	}
	return ws.NewLocalProjectEventBus()
}

func buildRateLimitHandler(cfg config.Config, redisClient redis.UniversalClient) gin.HandlerFunc {
	if redisClient != nil {
		return httpapi.NewRedisSlidingWindowRateLimiter(
			redisClient,
			cfg.HTTP.RateLimit.Requests,
			cfg.HTTP.RateLimit.Window,
			cfg.Redis.KeyPrefix,
		).Handler()
	}
	return httpapi.NewSlidingWindowRateLimiter(cfg.HTTP.RateLimit.Requests, cfg.HTTP.RateLimit.Window).Handler()
}

func buildBlobStorage(cfg config.Config) (blob.Storage, error) {
	if !cfg.R2.Enabled() {
		return blob.NoopStorage{}, nil
	}
	storage, err := blob.NewR2Storage(cfg.R2.Endpoint, cfg.R2.AccessKeyID, cfg.R2.SecretAccessKey)
	if err != nil {
		return nil, err
	}
	return storage, nil
}

func buildMailer(cfg config.Config) mailer.Sender {
	if !cfg.Resend.Enabled() {
		return mailer.NoopSender{}
	}
	return mailer.NewResendSender(cfg.Resend.APIKey, cfg.Resend.FromAddress)
}

func buildPushSender(cfg config.Config) push.Sender {
	return push.NewExpoSender(cfg.ExpoPush.AccessToken)
}
