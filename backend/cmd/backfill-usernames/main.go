package main

import (
	"context"
	"log/slog"
	"os"

	"kompleteflow/backend/internal/app"
	"kompleteflow/backend/internal/config"
	"kompleteflow/backend/internal/identity"
	"kompleteflow/backend/internal/logging"
	"kompleteflow/backend/internal/store"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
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
	logger := baseLogger.With("component", "backfill-usernames")
	slog.SetDefault(logger)

	persistence, err := buildStore(cfg)
	if err != nil {
		logger.Error("build store", "error", err)
		os.Exit(1)
	}
	defer persistence.Close()

	service := app.NewService(
		persistence,
		nil,
		app.WithIdentityProvider(identity.NewClerkProvider(cfg.Clerk.SecretKey)),
	)

	report, err := service.BackfillMissingUsernames(context.Background())
	if err != nil {
		logger.Error("backfill usernames", "error", err)
		os.Exit(1)
	}

	for _, failure := range report.Failures {
		logger.Error(
			"username backfill failed",
			"user_id",
			failure.UserID,
			"error",
			failure.Error,
		)
	}

	logger.Info(
		"username backfill complete",
		"scanned",
		report.Scanned,
		"updated",
		report.Updated,
		"skipped",
		report.Skipped,
		"failed",
		report.Failed,
	)

	if report.Failed > 0 {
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
