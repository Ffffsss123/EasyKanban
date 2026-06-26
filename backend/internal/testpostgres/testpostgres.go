package testpostgres

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"kompleteflow/backend/internal/config"
	"kompleteflow/backend/internal/migrate"
	"kompleteflow/backend/internal/store"
)

var (
	sharedRuntimeMu sync.Mutex
	sharedRuntime   *runtimeState
)

type runtimeState struct {
	adminPool  *pgxpool.Pool
	connString string
	schemaName string
	refCount   int
	testMu     sync.Mutex
}

func NewStore(t testing.TB) *store.PostgresStore {
	t.Helper()

	runtimeState, err := acquireRuntime()
	if err != nil {
		t.Fatalf("prepare postgres-backed tests: %v", err)
	}
	runtimeState.testMu.Lock()

	storeConfig, err := pgxpool.ParseConfig(runtimeState.connString)
	if err != nil {
		t.Fatalf("parse store db config: %v", err)
	}
	storeConfig.MaxConns = 4
	storeConfig.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec
	if storeConfig.ConnConfig.RuntimeParams == nil {
		storeConfig.ConnConfig.RuntimeParams = map[string]string{}
	}
	storeConfig.ConnConfig.RuntimeParams["search_path"] = runtimeState.schemaName

	pool, err := pgxpool.NewWithConfig(context.Background(), storeConfig)
	if err != nil {
		runtimeState.testMu.Unlock()
		releaseRuntime(runtimeState)
		t.Fatalf("connect test db: %v", err)
	}

	if err := resetSchema(context.Background(), pool, runtimeState.schemaName); err != nil {
		pool.Close()
		runtimeState.testMu.Unlock()
		releaseRuntime(runtimeState)
		t.Fatalf("reset test schema: %v", err)
	}

	t.Cleanup(func() {
		pool.Close()
		runtimeState.testMu.Unlock()
		releaseRuntime(runtimeState)
	})

	return store.NewPostgresStoreWithTx(pool, nil)
}

func acquireRuntime() (*runtimeState, error) {
	sharedRuntimeMu.Lock()
	defer sharedRuntimeMu.Unlock()

	if sharedRuntime != nil {
		sharedRuntime.refCount++
		return sharedRuntime, nil
	}

	if err := loadBackendEnv(); err != nil {
		return nil, fmt.Errorf("load local env: %w", err)
	}

	connString, err := testConnString()
	if err != nil {
		return nil, fmt.Errorf("resolve test database: %w", err)
	}

	adminConfig, err := pgxpool.ParseConfig(connString)
	if err != nil {
		return nil, fmt.Errorf("parse admin db config: %w", err)
	}
	adminConfig.MaxConns = 2

	adminPool, err := pgxpool.NewWithConfig(context.Background(), adminConfig)
	if err != nil {
		return nil, fmt.Errorf("connect admin db: %w", err)
	}

	schemaName := randomSchemaName()
	if _, err := adminPool.Exec(context.Background(), fmt.Sprintf(`create schema "%s"`, schemaName)); err != nil {
		adminPool.Close()
		return nil, fmt.Errorf("create test schema: %w", err)
	}

	pool, err := newSchemaPool(connString, schemaName)
	if err != nil {
		_, _ = adminPool.Exec(context.Background(), fmt.Sprintf(`drop schema if exists "%s" cascade`, schemaName))
		adminPool.Close()
		return nil, fmt.Errorf("connect test db: %w", err)
	}
	if err := migrate.Apply(context.Background(), pool, migrationsDir()); err != nil {
		pool.Close()
		_, _ = adminPool.Exec(context.Background(), fmt.Sprintf(`drop schema if exists "%s" cascade`, schemaName))
		adminPool.Close()
		return nil, fmt.Errorf("apply migrations: %w", err)
	}
	pool.Close()

	sharedRuntime = &runtimeState{
		adminPool:  adminPool,
		connString: connString,
		schemaName: schemaName,
		refCount:   1,
	}
	return sharedRuntime, nil
}

func releaseRuntime(runtimeState *runtimeState) {
	sharedRuntimeMu.Lock()
	defer sharedRuntimeMu.Unlock()

	if sharedRuntime != runtimeState {
		return
	}
	runtimeState.refCount--
	if runtimeState.refCount > 0 {
		return
	}

	_, _ = runtimeState.adminPool.Exec(context.Background(), fmt.Sprintf(`drop schema if exists "%s" cascade`, runtimeState.schemaName))
	runtimeState.adminPool.Close()
	sharedRuntime = nil
}

func newSchemaPool(connString, schemaName string) (*pgxpool.Pool, error) {
	storeConfig, err := pgxpool.ParseConfig(connString)
	if err != nil {
		return nil, err
	}
	storeConfig.MaxConns = 4
	storeConfig.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec
	if storeConfig.ConnConfig.RuntimeParams == nil {
		storeConfig.ConnConfig.RuntimeParams = map[string]string{}
	}
	storeConfig.ConnConfig.RuntimeParams["search_path"] = schemaName
	return pgxpool.NewWithConfig(context.Background(), storeConfig)
}

func resetSchema(ctx context.Context, pool *pgxpool.Pool, schemaName string) error {
	rows, err := pool.Query(
		ctx,
		`select quote_ident(tablename)
		from pg_tables
		where schemaname = $1
			and tablename <> 'schema_migrations'
		order by tablename asc`,
		schemaName,
	)
	if err != nil {
		return err
	}
	defer rows.Close()

	tables := make([]string, 0)
	for rows.Next() {
		var table string
		if err := rows.Scan(&table); err != nil {
			return err
		}
		tables = append(tables, table)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if len(tables) == 0 {
		return nil
	}

	_, err = pool.Exec(ctx, "truncate table "+strings.Join(tables, ", ")+" restart identity cascade")
	return err
}

func testConnString() (string, error) {
	if url := os.Getenv("KOMPLETEFLOW_TEST_DATABASE_URL"); url != "" {
		return url, nil
	}
	if url := os.Getenv("KOMPLETEFLOW_DATABASE_URL"); url != "" {
		return url, nil
	}

	db := config.DatabaseConfig{
		Host:     os.Getenv("KOMPLETEFLOW_DATABASE_HOST"),
		Name:     os.Getenv("KOMPLETEFLOW_DATABASE_NAME"),
		User:     os.Getenv("KOMPLETEFLOW_DATABASE_USER"),
		Password: os.Getenv("KOMPLETEFLOW_DATABASE_PASSWORD"),
		SSLMode:  envOrDefault("KOMPLETEFLOW_DATABASE_SSL_MODE", "require"),
		Port:     5432,
	}
	if rawPort := os.Getenv("KOMPLETEFLOW_DATABASE_PORT"); rawPort != "" {
		var port uint16
		_, err := fmt.Sscanf(rawPort, "%d", &port)
		if err != nil {
			return "", fmt.Errorf("parse KOMPLETEFLOW_DATABASE_PORT: %w", err)
		}
		db.Port = port
	}
	if db.Host == "" || db.Name == "" || db.User == "" {
		return "", fmt.Errorf("set KOMPLETEFLOW_TEST_DATABASE_URL or KOMPLETEFLOW_DATABASE_URL (or KOMPLETEFLOW_DATABASE_* fields) for postgres-backed tests")
	}
	return db.ConnString(), nil
}

func envOrDefault(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func migrationsDir() string {
	_, file, _, _ := runtime.Caller(0)
	return filepath.Join(filepath.Dir(file), "..", "..", "migrations")
}

func backendRoot() string {
	_, file, _, _ := runtime.Caller(0)
	return filepath.Join(filepath.Dir(file), "..", "..")
}

func loadBackendEnv() error {
	root := backendRoot()
	candidates := []string{
		filepath.Join(root, ".env.local"),
		filepath.Join(root, ".env"),
	}

	files := make([]string, 0, len(candidates))
	for _, candidate := range candidates {
		info, err := os.Stat(candidate)
		switch {
		case err == nil && !info.IsDir():
			files = append(files, candidate)
		case errors.Is(err, os.ErrNotExist):
			continue
		case err != nil:
			return err
		}
	}
	if len(files) == 0 {
		return nil
	}
	return godotenv.Load(files...)
}

func randomSchemaName() string {
	var bytes [6]byte
	if _, err := rand.Read(bytes[:]); err != nil {
		panic(fmt.Sprintf("random schema name: %v", err))
	}
	return "test_" + hex.EncodeToString(bytes[:])
}
