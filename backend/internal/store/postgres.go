package store

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var _ Store = (*PostgresStore)(nil)

var _ UnitOfWork = (*PostgresStore)(nil)

type PostgresStore struct {
	pool *pgxpool.Pool
	tx   pgx.Tx
}

type queryable interface {
	Exec(ctx context.Context, sql string, arguments ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type storeFailure struct {
	err error
}

const maxStorePageLimit = 500

func NewPostgresStoreWithTx(pool *pgxpool.Pool, tx pgx.Tx) *PostgresStore {
	return &PostgresStore{pool: pool, tx: tx}
}

func (s *PostgresStore) WithWrite(fn func(RepositorySet)) (err error) {
	if s.tx != nil {
		fn(s)
		return nil
	}
	tx, err := s.pool.Begin(context.Background())
	if err != nil {
		return err
	}
	scoped := s.withTx(tx)
	defer func() {
		if recovered := recover(); recovered != nil {
			_ = tx.Rollback(context.Background())
			if failure, ok := recovered.(storeFailure); ok {
				err = failure.err
				return
			}
			panic(recovered)
		}
		if err != nil {
			_ = tx.Rollback(context.Background())
			return
		}
		err = tx.Commit(context.Background())
	}()

	fn(scoped)
	return nil
}

func (s *PostgresStore) WithRead(fn func(RepositorySet)) (err error) {
	fn(s)
	return nil
}

func (s *PostgresStore) Close() error {
	s.pool.Close()
	return nil
}

func (s *PostgresStore) withTx(tx pgx.Tx) *PostgresStore {
	return &PostgresStore{
		pool: s.pool,
		tx:   tx,
	}
}

func (s *PostgresStore) Now() time.Time {
	return time.Now().UTC()
}

func (s *PostgresStore) NewID(prefix string) string {
	var next int
	s.mustScanRow(
		s.runner().QueryRow(
			context.Background(),
			`insert into app_sequences (name, value)
			values ($1, 1)
			on conflict (name)
			do update set value = app_sequences.value + 1
			returning value`,
			prefix,
		),
		&next,
	)
	return fmt.Sprintf("%s_%06d", prefix, next)
}
