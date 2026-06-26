package config

import (
	"log/slog"
	"maps"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestLoadRequiresDatabaseConfigByDefault(t *testing.T) {
	cfg, err := loadTestConfig(t, nil)
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if cfg.Server.Addr != ":8080" {
		t.Fatalf("addr = %q", cfg.Server.Addr)
	}
	if cfg.Server.MigrationsDir != "migrations" {
		t.Fatalf("migrations dir = %q", cfg.Server.MigrationsDir)
	}
	if cfg.Server.AllowSelfServeCompanies {
		t.Fatal("self-serve company creation should default to disabled")
	}
	if cfg.Environment.Name != "development" {
		t.Fatalf("environment = %q", cfg.Environment.Name)
	}
	if cfg.Logging.Level != slog.LevelInfo {
		t.Fatalf("log level = %s", cfg.Logging.Level)
	}
	if cfg.Database.Port != 5432 {
		t.Fatalf("database port = %d", cfg.Database.Port)
	}
	if cfg.Database.SSLMode != "require" {
		t.Fatalf("database ssl mode = %q", cfg.Database.SSLMode)
	}
	if cfg.Database.MaxConns != 10 {
		t.Fatalf("max conns = %d", cfg.Database.MaxConns)
	}
	if len(cfg.HTTP.CORSAllowedOrigins) != 1 || cfg.HTTP.CORSAllowedOrigins[0] != "*" {
		t.Fatalf("cors origins = %v", cfg.HTTP.CORSAllowedOrigins)
	}
	if cfg.HTTP.RateLimit.Requests != 60 {
		t.Fatalf("rate limit requests = %d", cfg.HTTP.RateLimit.Requests)
	}
	if cfg.HTTP.RateLimit.Window != time.Minute {
		t.Fatalf("rate limit window = %s", cfg.HTTP.RateLimit.Window)
	}
	if cfg.HTTP.AvatarMaxBytes != 2*1024*1024 {
		t.Fatalf("avatar max bytes = %d", cfg.HTTP.AvatarMaxBytes)
	}
	if cfg.HTTP.AttachmentMaxBytes != 25*1024*1024 {
		t.Fatalf("attachment max bytes = %d", cfg.HTTP.AttachmentMaxBytes)
	}
	if cfg.Attachments.Bucket != "kompleteflow-attachments" {
		t.Fatalf("storage bucket = %q", cfg.Attachments.Bucket)
	}
	if cfg.Attachments.PublicBaseURL != "" {
		t.Fatalf("public base url = %q", cfg.Attachments.PublicBaseURL)
	}
	if cfg.Resend.Enabled() {
		t.Fatalf("resend should be disabled by default, got %+v", cfg.Resend)
	}
	if cfg.Redis.Enabled() {
		t.Fatalf("redis should be disabled by default, got %+v", cfg.Redis)
	}
	if cfg.Redis.KeyPrefix != "kompleteflow:development" {
		t.Fatalf("redis key prefix = %q", cfg.Redis.KeyPrefix)
	}
	if cfg.Clerk.SecretKey != "test_clerk_secret" {
		t.Fatalf("clerk secret key = %q", cfg.Clerk.SecretKey)
	}
}

func TestLoadRequiresDatabaseHostWhenURLIsMissing(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_DATABASE_URL":  "",
		"KOMPLETEFLOW_DATABASE_HOST": "",
		"KOMPLETEFLOW_DATABASE_NAME": "",
		"KOMPLETEFLOW_DATABASE_USER": "",
	})
	if err == nil {
		t.Fatal("expected postgres config error")
	}
	if err.Error() != "KOMPLETEFLOW_DATABASE_HOST is required when KOMPLETEFLOW_DATABASE_URL is not set" {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLoadReadsDatabaseFields(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_DATABASE_HOST":     "containers-us-west-123.railway.app",
		"KOMPLETEFLOW_DATABASE_PORT":     "6543",
		"KOMPLETEFLOW_DATABASE_NAME":     "railway",
		"KOMPLETEFLOW_DATABASE_USER":     "postgres",
		"KOMPLETEFLOW_DATABASE_PASSWORD": "p@ss word",
		"KOMPLETEFLOW_DATABASE_SSL_MODE": "require",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if cfg.Database.Host != "containers-us-west-123.railway.app" {
		t.Fatalf("database host = %q", cfg.Database.Host)
	}
	if cfg.Database.Port != 6543 {
		t.Fatalf("database port = %d", cfg.Database.Port)
	}
	if cfg.Database.Name != "railway" {
		t.Fatalf("database name = %q", cfg.Database.Name)
	}
	if cfg.Database.User != "postgres" {
		t.Fatalf("database user = %q", cfg.Database.User)
	}
	if cfg.Database.ConnString() != "postgresql://postgres:p%40ss%20word@containers-us-west-123.railway.app:6543/railway?sslmode=require" {
		t.Fatalf("database connection string = %q", cfg.Database.ConnString())
	}
}

func TestLoadReadsDatabaseURL(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_DATABASE_URL": "postgresql://postgres:secret@db.example.com:5432/kompleteflow?sslmode=require",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if cfg.Database.URL == "" {
		t.Fatal("expected database url")
	}
	if cfg.Database.ConnString() != "postgresql://postgres:secret@db.example.com:5432/kompleteflow?sslmode=require" {
		t.Fatalf("database connection string = %q", cfg.Database.ConnString())
	}
}

func TestLoadUsesPortWhenAddrIsUnset(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"PORT": "9090",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if cfg.Server.Addr != ":9090" {
		t.Fatalf("addr = %q", cfg.Server.Addr)
	}
}

func TestLoadPrefersExplicitAddrOverPort(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_ADDR": "0.0.0.0:8088",
		"PORT":              "9090",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if cfg.Server.Addr != "0.0.0.0:8088" {
		t.Fatalf("addr = %q", cfg.Server.Addr)
	}
}

func TestLoadReadsR2StorageFields(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_R2_ENDPOINT":          "https://account.r2.cloudflarestorage.com",
		"KOMPLETEFLOW_R2_ACCESS_KEY_ID":     "access-key-id",
		"KOMPLETEFLOW_R2_SECRET_ACCESS_KEY": "secret-access-key",
		"KOMPLETEFLOW_R2_PUBLIC_BASE_URL":   "https://komplete-attach.tty0.top",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if !cfg.R2.Enabled() {
		t.Fatalf("expected r2 storage config, got %+v", cfg)
	}
	if cfg.Attachments.PublicBaseURL != "https://komplete-attach.tty0.top" {
		t.Fatalf("unexpected public base url: %q", cfg.Attachments.PublicBaseURL)
	}
	if cfg.Attachments.Bucket != "kompleteflow-attachments" {
		t.Fatalf("unexpected storage bucket: %q", cfg.Attachments.Bucket)
	}
}

func TestLoadRejectsPartialR2Config(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_R2_ENDPOINT": "https://account.r2.cloudflarestorage.com",
	})
	if err == nil {
		t.Fatal("expected partial r2 config error")
	}
	if err.Error() != "KOMPLETEFLOW_R2_ACCESS_KEY_ID is required when Cloudflare R2 is configured" {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLoadReadsResendFields(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_RESEND_API_KEY":      "re_test_api_key",
		"KOMPLETEFLOW_RESEND_FROM_ADDRESS": "notify@example.com",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if !cfg.Resend.Enabled() {
		t.Fatalf("expected resend config, got %+v", cfg)
	}
	if cfg.Resend.APIKey != "re_test_api_key" {
		t.Fatalf("unexpected resend api key: %q", cfg.Resend.APIKey)
	}
}

func TestLoadRejectsResendWithoutFromAddress(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_RESEND_API_KEY": "re_test_api_key",
	})
	if err == nil {
		t.Fatal("expected resend config error")
	}
	if err.Error() != "KOMPLETEFLOW_RESEND_FROM_ADDRESS is required when Resend is configured" {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLoadRejectsResendWithoutAPIKey(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_RESEND_FROM_ADDRESS": "notify@example.com",
	})
	if err == nil {
		t.Fatal("expected resend config error")
	}
	if err.Error() != "KOMPLETEFLOW_RESEND_API_KEY is required when Resend is configured" {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLoadRejectsInvalidResendFromAddress(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_RESEND_API_KEY":      "re_test_api_key",
		"KOMPLETEFLOW_RESEND_FROM_ADDRESS": "invalid-address",
	})
	if err == nil {
		t.Fatal("expected resend config error")
	}
	if err.Error() != `invalid KOMPLETEFLOW_RESEND_FROM_ADDRESS: "invalid-address"` {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLoadReadsStandardClerkSecretKey(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"CLERK_SECRET_KEY": "clerk_sk_test_123",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if cfg.Clerk.SecretKey != "clerk_sk_test_123" {
		t.Fatalf("unexpected clerk secret key: %q", cfg.Clerk.SecretKey)
	}
}

func TestLoadReadsRateLimitFields(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_LOG_LEVEL":            "debug",
		"KOMPLETEFLOW_RATE_LIMIT_REQUESTS":  "120",
		"KOMPLETEFLOW_RATE_LIMIT_WINDOW":    "90s",
		"KOMPLETEFLOW_AVATAR_MAX_BYTES":     "4096",
		"KOMPLETEFLOW_ATTACHMENT_MAX_BYTES": "8192",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if cfg.HTTP.RateLimit.Requests != 120 {
		t.Fatalf("unexpected rate limit requests: %d", cfg.HTTP.RateLimit.Requests)
	}
	if cfg.HTTP.RateLimit.Window != 90*time.Second {
		t.Fatalf("unexpected rate limit window: %s", cfg.HTTP.RateLimit.Window)
	}
	if cfg.HTTP.AvatarMaxBytes != 4096 {
		t.Fatalf("unexpected avatar max bytes: %d", cfg.HTTP.AvatarMaxBytes)
	}
	if cfg.HTTP.AttachmentMaxBytes != 8192 {
		t.Fatalf("unexpected attachment max bytes: %d", cfg.HTTP.AttachmentMaxBytes)
	}
	if cfg.Logging.Level != slog.LevelDebug {
		t.Fatalf("unexpected log level: %s", cfg.Logging.Level)
	}
}

func TestLoadReadsRedisFields(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_ENV":              "test",
		"KOMPLETEFLOW_REDIS_URL":        "redis://localhost:6379/2",
		"KOMPLETEFLOW_REDIS_KEY_PREFIX": " kompleteflow:test-suite: ",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if !cfg.Redis.Enabled() {
		t.Fatalf("expected redis config, got %+v", cfg.Redis)
	}
	if cfg.Redis.URL != "redis://localhost:6379/2" {
		t.Fatalf("redis url = %q", cfg.Redis.URL)
	}
	if cfg.Redis.KeyPrefix != "kompleteflow:test-suite" {
		t.Fatalf("redis key prefix = %q", cfg.Redis.KeyPrefix)
	}
}

func TestLoadRejectsInvalidRedisURL(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_REDIS_URL": "https://redis.example.com",
	})
	if err == nil {
		t.Fatal("expected redis url error")
	}
	if err.Error() != `invalid KOMPLETEFLOW_REDIS_URL scheme: "https"` {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLoadReadsEnvironment(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_ENV": " TEST ",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if cfg.Environment.Name != "test" {
		t.Fatalf("environment = %q", cfg.Environment.Name)
	}
}

func TestLoadRejectsInvalidEnvironment(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_ENV": "staging",
	})
	if err == nil {
		t.Fatal("expected invalid environment error")
	}
	if err.Error() != "KOMPLETEFLOW_ENV must be development, test, or production" {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestProductionRejectsWildcardCORS(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_ENV": "production",
	})
	if err == nil {
		t.Fatal("expected production cors error")
	}
	if err.Error() != "KOMPLETEFLOW_CORS_ALLOW_ORIGINS cannot be wildcard in production" {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestProductionRequiresBackingServices(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_ENV":                "production",
		"KOMPLETEFLOW_CORS_ALLOW_ORIGINS": "https://app.example.com",
	})
	if err == nil {
		t.Fatal("expected production r2 error")
	}
	if err.Error() != "Cloudflare R2 must be configured in production" {
		t.Fatalf("unexpected error: %v", err)
	}

	cfg, err := loadTestConfig(t, productionConfigOverrides(map[string]string{
		"KOMPLETEFLOW_RESEND_API_KEY":      "",
		"KOMPLETEFLOW_RESEND_FROM_ADDRESS": "",
	}))
	if err == nil {
		t.Fatal("expected production resend error")
	}
	if err.Error() != "Resend must be configured in production" {
		t.Fatalf("unexpected error: %v", err)
	}

	cfg, err = loadTestConfig(t, productionConfigOverrides(map[string]string{
		"KOMPLETEFLOW_REDIS_URL": "",
	}))
	if err == nil {
		t.Fatal("expected production redis error")
	}
	if err.Error() != "Redis must be configured in production" {
		t.Fatalf("unexpected error: %v", err)
	}

	cfg, err = loadTestConfig(t, productionConfigOverrides(nil))
	if err != nil {
		t.Fatalf("load production config: %v", err)
	}
	if cfg.Environment.Name != "production" || !cfg.R2.Enabled() || !cfg.Resend.Enabled() || !cfg.Redis.Enabled() {
		t.Fatalf("unexpected production config: %+v", cfg)
	}
}

func TestLoadReadsCORSAllowedOrigins(t *testing.T) {
	cfg, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_CORS_ALLOW_ORIGINS": "http://localhost:3000, http://127.0.0.1:8081",
	})
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if len(cfg.HTTP.CORSAllowedOrigins) != 2 {
		t.Fatalf("unexpected cors origins length: %v", cfg.HTTP.CORSAllowedOrigins)
	}
	if cfg.HTTP.CORSAllowedOrigins[0] != "http://localhost:3000" || cfg.HTTP.CORSAllowedOrigins[1] != "http://127.0.0.1:8081" {
		t.Fatalf("unexpected cors origins: %v", cfg.HTTP.CORSAllowedOrigins)
	}
}

func TestLoadRejectsInvalidLogLevel(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_LOG_LEVEL": "verbose",
	})
	if err == nil {
		t.Fatal("expected invalid log level error")
	}
	if !strings.Contains(err.Error(), "Level") || !strings.Contains(err.Error(), "verbose") {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLoadRejectsNonPositiveUploadLimits(t *testing.T) {
	_, err := loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_AVATAR_MAX_BYTES": "0",
	})
	if err == nil {
		t.Fatal("expected avatar max bytes error")
	}
	if err.Error() != "KOMPLETEFLOW_AVATAR_MAX_BYTES must be positive" {
		t.Fatalf("unexpected error: %v", err)
	}

	_, err = loadTestConfig(t, map[string]string{
		"KOMPLETEFLOW_ATTACHMENT_MAX_BYTES": "-1",
	})
	if err == nil {
		t.Fatal("expected attachment max bytes error")
	}
	if err.Error() != "KOMPLETEFLOW_ATTACHMENT_MAX_BYTES must be positive" {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLoadLocalEnvFromDirLoadsFilesInExpectedOrder(t *testing.T) {
	dir := t.TempDir()
	writeTestFile(t, filepath.Join(dir, ".env"), "KOMPLETEFLOW_ADDR=:7000\n")
	writeTestFile(t, filepath.Join(dir, ".env.local"), "KOMPLETEFLOW_ADDR=:8000\n")

	var loaded []string
	err := loadLocalEnvFromDir(dir, func(files ...string) error {
		loaded = append([]string(nil), files...)
		return nil
	})
	if err != nil {
		t.Fatalf("load local env: %v", err)
	}
	if len(loaded) != 2 {
		t.Fatalf("loaded files = %v", loaded)
	}
	if loaded[0] != filepath.Join(dir, ".env.local") || loaded[1] != filepath.Join(dir, ".env") {
		t.Fatalf("unexpected load order: %v", loaded)
	}
}

func loadTestConfig(t *testing.T, overrides map[string]string) (Config, error) {
	t.Helper()

	environment := map[string]string{
		"CLERK_SECRET_KEY":           "test_clerk_secret",
		"KOMPLETEFLOW_DATABASE_HOST": "db.example.com",
		"KOMPLETEFLOW_DATABASE_NAME": "kompleteflow",
		"KOMPLETEFLOW_DATABASE_USER": "postgres",
	}
	maps.Copy(environment, overrides)

	return load(environment)
}

func writeTestFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("write %s: %v", path, err)
	}
}

func productionConfigOverrides(overrides map[string]string) map[string]string {
	environment := map[string]string{
		"KOMPLETEFLOW_ENV":                  "production",
		"KOMPLETEFLOW_CORS_ALLOW_ORIGINS":   "https://app.example.com",
		"KOMPLETEFLOW_R2_ENDPOINT":          "https://account.r2.cloudflarestorage.com",
		"KOMPLETEFLOW_R2_ACCESS_KEY_ID":     "access-key-id",
		"KOMPLETEFLOW_R2_SECRET_ACCESS_KEY": "secret-access-key",
		"KOMPLETEFLOW_R2_PUBLIC_BASE_URL":   "https://attachments.example.com",
		"KOMPLETEFLOW_RESEND_API_KEY":       "re_test_api_key",
		"KOMPLETEFLOW_RESEND_FROM_ADDRESS":  "notify@example.com",
		"KOMPLETEFLOW_REDIS_URL":            "redis://localhost:6379/0",
	}
	maps.Copy(environment, overrides)

	return environment
}
