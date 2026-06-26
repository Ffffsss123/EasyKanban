package config

import (
	"fmt"
	"log/slog"
	"net"
	"net/mail"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	env "github.com/caarlos0/env/v11"
)

type Config struct {
	Environment EnvironmentConfig
	Server      ServerConfig      `envPrefix:"KOMPLETEFLOW_"`
	Database    DatabaseConfig    `envPrefix:"KOMPLETEFLOW_"`
	HTTP        HTTPConfig        `envPrefix:"KOMPLETEFLOW_"`
	Logging     LoggingConfig     `envPrefix:"KOMPLETEFLOW_"`
	R2          R2Config          `envPrefix:"KOMPLETEFLOW_"`
	Attachments AttachmentsConfig `envPrefix:"KOMPLETEFLOW_"`
	Resend      ResendConfig      `envPrefix:"KOMPLETEFLOW_"`
	ExpoPush    ExpoPushConfig    `envPrefix:"KOMPLETEFLOW_"`
	Redis       RedisConfig       `envPrefix:"KOMPLETEFLOW_"`
	Clerk       ClerkConfig
}

type EnvironmentConfig struct {
	Name string `env:"KOMPLETEFLOW_ENV" envDefault:"development"`
}

type ServerConfig struct {
	Addr                    string `env:"ADDR"`
	MigrationsDir           string `env:"MIGRATIONS_DIR" envDefault:"migrations"`
	AllowSelfServeCompanies bool   `env:"ALLOW_SELF_SERVE_COMPANIES" envDefault:"false"`
}

type DatabaseConfig struct {
	URL      string `env:"DATABASE_URL"`
	Host     string `env:"DATABASE_HOST"`
	Port     uint16 `env:"DATABASE_PORT" envDefault:"5432"`
	Name     string `env:"DATABASE_NAME"`
	User     string `env:"DATABASE_USER"`
	Password string `env:"DATABASE_PASSWORD"`
	SSLMode  string `env:"DATABASE_SSL_MODE" envDefault:"require"`
	MaxConns int32  `env:"PG_MAX_CONNS" envDefault:"10"`
}

type HTTPConfig struct {
	CORSAllowedOrigins []string        `env:"CORS_ALLOW_ORIGINS" envDefault:"*"`
	RateLimit          RateLimitConfig `envPrefix:"RATE_LIMIT_"`
	AvatarMaxBytes     int64           `env:"AVATAR_MAX_BYTES" envDefault:"2097152"`
	AttachmentMaxBytes int64           `env:"ATTACHMENT_MAX_BYTES" envDefault:"26214400"`
}

type RateLimitConfig struct {
	Requests int           `env:"REQUESTS" envDefault:"60"`
	Window   time.Duration `env:"WINDOW" envDefault:"1m"`
}

type LoggingConfig struct {
	Level slog.Level `env:"LOG_LEVEL" envDefault:"info"`
}

type R2Config struct {
	Endpoint        string `env:"R2_ENDPOINT"`
	AccessKeyID     string `env:"R2_ACCESS_KEY_ID"`
	SecretAccessKey string `env:"R2_SECRET_ACCESS_KEY"`
}

type AttachmentsConfig struct {
	Bucket        string `env:"R2_BUCKET" envDefault:"kompleteflow-attachments"`
	PublicBaseURL string `env:"R2_PUBLIC_BASE_URL"`
}

type ResendConfig struct {
	APIKey      string `env:"RESEND_API_KEY"`
	FromAddress string `env:"RESEND_FROM_ADDRESS"`
}

type ExpoPushConfig struct {
	AccessToken string `env:"EXPO_PUSH_ACCESS_TOKEN"`
}

type RedisConfig struct {
	URL       string `env:"REDIS_URL"`
	KeyPrefix string `env:"REDIS_KEY_PREFIX"`
}

type ClerkConfig struct {
	SecretKey string `env:"CLERK_SECRET_KEY"`
}

func Load() (Config, error) {
	return load(nil)
}

func load(environment map[string]string) (Config, error) {
	var cfg Config
	var err error

	if environment == nil {
		err = env.Parse(&cfg)
	} else {
		err = env.ParseWithOptions(&cfg, env.Options{Environment: environment})
	}
	if err != nil {
		return Config{}, fmt.Errorf("parse config: %w", err)
	}

	cfg.normalize(environment)
	if err := cfg.Validate(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

func (cfg *Config) normalize(environment map[string]string) {
	cfg.Environment.Name = strings.ToLower(strings.TrimSpace(cfg.Environment.Name))

	cfg.Server.Addr = resolveServerAddr(cfg.Server.Addr, environment)
	cfg.Server.MigrationsDir = strings.TrimSpace(cfg.Server.MigrationsDir)

	cfg.Database.URL = strings.TrimSpace(cfg.Database.URL)
	cfg.Database.Host = strings.TrimSpace(cfg.Database.Host)
	cfg.Database.Name = strings.TrimSpace(cfg.Database.Name)
	cfg.Database.User = strings.TrimSpace(cfg.Database.User)
	cfg.Database.SSLMode = strings.TrimSpace(cfg.Database.SSLMode)

	cfg.HTTP.CORSAllowedOrigins = normalizeOrigins(cfg.HTTP.CORSAllowedOrigins)

	cfg.R2.Endpoint = strings.TrimSpace(cfg.R2.Endpoint)
	cfg.R2.AccessKeyID = strings.TrimSpace(cfg.R2.AccessKeyID)

	cfg.Attachments.Bucket = strings.TrimSpace(cfg.Attachments.Bucket)
	cfg.Attachments.PublicBaseURL = strings.TrimSpace(cfg.Attachments.PublicBaseURL)

	cfg.Resend.APIKey = strings.TrimSpace(cfg.Resend.APIKey)
	cfg.Resend.FromAddress = strings.TrimSpace(cfg.Resend.FromAddress)

	cfg.Redis.URL = strings.TrimSpace(cfg.Redis.URL)
	cfg.Redis.KeyPrefix = normalizeRedisKeyPrefix(cfg.Redis.KeyPrefix, cfg.Environment.Name)

	cfg.Clerk.SecretKey = strings.TrimSpace(cfg.Clerk.SecretKey)
}

func resolveServerAddr(addr string, environment map[string]string) string {
	trimmedAddr := strings.TrimSpace(addr)
	if trimmedAddr != "" {
		return trimmedAddr
	}

	port := strings.TrimSpace(lookupEnv(environment, "PORT"))
	if port == "" {
		return ":8080"
	}
	if strings.HasPrefix(port, ":") {
		return port
	}
	return ":" + port
}

func lookupEnv(environment map[string]string, key string) string {
	if environment != nil {
		return environment[key]
	}
	return os.Getenv(key)
}

func (cfg Config) Validate() error {
	if err := validateEnvironment(cfg.Environment.Name); err != nil {
		return err
	}
	if cfg.Server.Addr == "" {
		return fmt.Errorf("KOMPLETEFLOW_ADDR cannot be empty")
	}
	if cfg.Server.MigrationsDir == "" {
		return fmt.Errorf("KOMPLETEFLOW_MIGRATIONS_DIR cannot be empty")
	}
	if cfg.Database.Port == 0 {
		return fmt.Errorf("KOMPLETEFLOW_DATABASE_PORT must be positive")
	}
	if cfg.Database.MaxConns <= 0 {
		return fmt.Errorf("KOMPLETEFLOW_PG_MAX_CONNS must be positive")
	}
	if cfg.HTTP.RateLimit.Requests < 0 {
		return fmt.Errorf("KOMPLETEFLOW_RATE_LIMIT_REQUESTS must be non-negative")
	}
	if cfg.HTTP.RateLimit.Window <= 0 {
		return fmt.Errorf("KOMPLETEFLOW_RATE_LIMIT_WINDOW must be positive")
	}
	if cfg.HTTP.AvatarMaxBytes <= 0 {
		return fmt.Errorf("KOMPLETEFLOW_AVATAR_MAX_BYTES must be positive")
	}
	if cfg.HTTP.AttachmentMaxBytes <= 0 {
		return fmt.Errorf("KOMPLETEFLOW_ATTACHMENT_MAX_BYTES must be positive")
	}
	if cfg.Database.URL == "" {
		switch {
		case cfg.Database.Host == "":
			return fmt.Errorf("KOMPLETEFLOW_DATABASE_HOST is required when KOMPLETEFLOW_DATABASE_URL is not set")
		case cfg.Database.Name == "":
			return fmt.Errorf("KOMPLETEFLOW_DATABASE_NAME is required when KOMPLETEFLOW_DATABASE_URL is not set")
		case cfg.Database.User == "":
			return fmt.Errorf("KOMPLETEFLOW_DATABASE_USER is required when KOMPLETEFLOW_DATABASE_URL is not set")
		case cfg.Database.SSLMode == "":
			return fmt.Errorf("KOMPLETEFLOW_DATABASE_SSL_MODE is required when KOMPLETEFLOW_DATABASE_URL is not set")
		}
	}

	if err := validateAllowedOrigins(cfg.HTTP.CORSAllowedOrigins); err != nil {
		return err
	}
	if err := validateR2(cfg.R2, cfg.Attachments); err != nil {
		return err
	}
	if err := validateResend(cfg.Resend); err != nil {
		return err
	}
	if err := validateRedis(cfg.Redis); err != nil {
		return err
	}
	if cfg.Clerk.SecretKey == "" {
		return fmt.Errorf("CLERK_SECRET_KEY is required")
	}
	if cfg.Environment.Name == "production" {
		if len(cfg.HTTP.CORSAllowedOrigins) == 1 && cfg.HTTP.CORSAllowedOrigins[0] == "*" {
			return fmt.Errorf("KOMPLETEFLOW_CORS_ALLOW_ORIGINS cannot be wildcard in production")
		}
		if !cfg.R2.Enabled() {
			return fmt.Errorf("Cloudflare R2 must be configured in production")
		}
		if !cfg.Resend.Enabled() {
			return fmt.Errorf("Resend must be configured in production")
		}
		if !cfg.Redis.Enabled() {
			return fmt.Errorf("Redis must be configured in production")
		}
	}
	return nil
}

func (cfg DatabaseConfig) ConnString() string {
	if cfg.URL != "" {
		return cfg.URL
	}

	query := url.Values{}
	query.Set("sslmode", cfg.SSLMode)

	return (&url.URL{
		Scheme:   "postgresql",
		User:     url.UserPassword(cfg.User, cfg.Password),
		Host:     net.JoinHostPort(cfg.Host, strconv.Itoa(int(cfg.Port))),
		Path:     cfg.Name,
		RawQuery: query.Encode(),
	}).String()
}

func (cfg R2Config) Enabled() bool {
	return strings.TrimSpace(cfg.Endpoint) != "" &&
		strings.TrimSpace(cfg.AccessKeyID) != "" &&
		strings.TrimSpace(cfg.SecretAccessKey) != ""
}

func (cfg ResendConfig) Enabled() bool {
	return strings.TrimSpace(cfg.APIKey) != "" && strings.TrimSpace(cfg.FromAddress) != ""
}

func (cfg RedisConfig) Enabled() bool {
	return strings.TrimSpace(cfg.URL) != ""
}

func validateEnvironment(value string) error {
	switch value {
	case "development", "test", "production":
		return nil
	default:
		return fmt.Errorf("KOMPLETEFLOW_ENV must be development, test, or production")
	}
}

func normalizeOrigins(origins []string) []string {
	if len(origins) == 0 {
		return []string{"*"}
	}

	result := make([]string, 0, len(origins))
	for _, origin := range origins {
		trimmed := strings.TrimSpace(origin)
		if trimmed == "" {
			continue
		}
		if trimmed == "*" {
			return []string{"*"}
		}
		result = append(result, trimmed)
	}
	if len(result) == 0 {
		return []string{"*"}
	}
	return result
}

func normalizeRedisKeyPrefix(prefix, environment string) string {
	prefix = strings.Trim(strings.TrimSpace(prefix), ":")
	if prefix == "" {
		return "kompleteflow:" + environment
	}
	return prefix
}

func validateAllowedOrigins(origins []string) error {
	for _, origin := range origins {
		trimmed := strings.TrimSpace(origin)
		if trimmed == "" || trimmed == "*" {
			continue
		}
		parsed, err := url.Parse(trimmed)
		if err != nil || parsed.Scheme == "" || parsed.Host == "" {
			return fmt.Errorf("invalid KOMPLETEFLOW_CORS_ALLOW_ORIGINS entry: %q", origin)
		}
	}
	return nil
}

func validateR2(r2 R2Config, attachments AttachmentsConfig) error {
	r2Configured := hasAny(r2.Endpoint, r2.AccessKeyID, r2.SecretAccessKey)
	if !r2Configured {
		if strings.TrimSpace(attachments.PublicBaseURL) != "" {
			return fmt.Errorf("KOMPLETEFLOW_R2_PUBLIC_BASE_URL requires Cloudflare R2 credentials")
		}
		return nil
	}

	switch {
	case strings.TrimSpace(r2.Endpoint) == "":
		return fmt.Errorf("KOMPLETEFLOW_R2_ENDPOINT is required when Cloudflare R2 is configured")
	case strings.TrimSpace(r2.AccessKeyID) == "":
		return fmt.Errorf("KOMPLETEFLOW_R2_ACCESS_KEY_ID is required when Cloudflare R2 is configured")
	case strings.TrimSpace(r2.SecretAccessKey) == "":
		return fmt.Errorf("KOMPLETEFLOW_R2_SECRET_ACCESS_KEY is required when Cloudflare R2 is configured")
	case strings.TrimSpace(attachments.Bucket) == "":
		return fmt.Errorf("KOMPLETEFLOW_R2_BUCKET is required when Cloudflare R2 is configured")
	}

	if err := validateAbsoluteURL("KOMPLETEFLOW_R2_ENDPOINT", r2.Endpoint, map[string]struct{}{"http": {}, "https": {}}); err != nil {
		return err
	}
	if err := validateAbsoluteURL("KOMPLETEFLOW_R2_PUBLIC_BASE_URL", attachments.PublicBaseURL, map[string]struct{}{"http": {}, "https": {}}); err != nil {
		return err
	}
	return nil
}

func validateResend(resend ResendConfig) error {
	resendConfigured := hasAny(resend.APIKey, resend.FromAddress)
	if !resendConfigured {
		return nil
	}

	switch {
	case strings.TrimSpace(resend.APIKey) == "":
		return fmt.Errorf("KOMPLETEFLOW_RESEND_API_KEY is required when Resend is configured")
	case strings.TrimSpace(resend.FromAddress) == "":
		return fmt.Errorf("KOMPLETEFLOW_RESEND_FROM_ADDRESS is required when Resend is configured")
	}

	if _, err := mail.ParseAddress(resend.FromAddress); err != nil {
		return fmt.Errorf("invalid KOMPLETEFLOW_RESEND_FROM_ADDRESS: %q", resend.FromAddress)
	}
	return nil
}

func validateRedis(redis RedisConfig) error {
	if !redis.Enabled() {
		return nil
	}
	parsed, err := url.Parse(redis.URL)
	if err != nil || parsed.Scheme == "" {
		return fmt.Errorf("invalid KOMPLETEFLOW_REDIS_URL")
	}
	switch parsed.Scheme {
	case "redis", "rediss", "unix":
		return nil
	default:
		return fmt.Errorf("invalid KOMPLETEFLOW_REDIS_URL scheme: %q", parsed.Scheme)
	}
}

func validateAbsoluteURL(key, value string, allowedSchemes map[string]struct{}) error {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return fmt.Errorf("invalid %s: %q", key, value)
	}
	if _, ok := allowedSchemes[parsed.Scheme]; !ok {
		return fmt.Errorf("invalid %s: %q", key, value)
	}
	return nil
}

func hasAny(values ...string) bool {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return true
		}
	}
	return false
}
