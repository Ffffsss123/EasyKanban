package main

import (
	"context"
	"log/slog"
	"os"
	"path/filepath"

	"github.com/jackc/pgx/v5/pgxpool"

	"kompleteflow/backend/internal/config"
	"kompleteflow/backend/internal/logging"
	"kompleteflow/backend/internal/migrate"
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
	logger := baseLogger.With("component", "migrate")
	slog.SetDefault(logger)

	poolConfig, err := pgxpool.ParseConfig(cfg.Database.ConnString())
	if err != nil {
		logger.Error("parse database config", "error", err)
		os.Exit(1)
	}
	poolConfig.MaxConns = cfg.Database.MaxConns

	pool, err := pgxpool.NewWithConfig(context.Background(), poolConfig)
	if err != nil {
		logger.Error("connect database", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	migrationsDir := cfg.Server.MigrationsDir
	if !filepath.IsAbs(migrationsDir) {
		cwd, cwdErr := os.Getwd()
		if cwdErr != nil {
			logger.Error("resolve working directory", "error", cwdErr)
			os.Exit(1)
		}
		migrationsDir = filepath.Join(cwd, migrationsDir)
	}

	if err := migrate.Apply(context.Background(), pool, migrationsDir); err != nil {
		logger.Error("apply migrations", "path", migrationsDir, "error", err)
		os.Exit(1)
	}

	logger.Info("applied migrations", "path", migrationsDir)
}
