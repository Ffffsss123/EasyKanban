package store

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kompleteflow/backend/internal/store/sqlcdb"
)

func marshalJSONParam(value any) (string, error) {
	payload, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	// pgx QueryExecModeExec treats []byte parameters as bytea. JSON/JSONB
	// parameters must be sent as text to avoid PostgreSQL 22P02 errors.
	return string(payload), nil
}

func toPGTimestamptz(value time.Time) pgtype.Timestamptz {
	return pgtype.Timestamptz{Time: value.UTC(), Valid: true}
}

func toNullablePGTimestamptz(value *time.Time) pgtype.Timestamptz {
	if value == nil {
		return pgtype.Timestamptz{}
	}
	return toPGTimestamptz(*value)
}

func timePointerFromPGTimestamptz(value pgtype.Timestamptz) *time.Time {
	if !value.Valid {
		return nil
	}
	result := value.Time
	return &result
}

func (s *PostgresStore) runner() queryable {
	if s.tx != nil {
		return s.tx
	}
	return s.pool
}

func (s *PostgresStore) queries() *sqlcdb.Queries {
	return sqlcdb.New(s.runner())
}

func (s *PostgresStore) mustExec(sql string, args ...any) {
	_, err := s.runner().Exec(context.Background(), sql, args...)
	if err != nil {
		panic(storeFailure{err: err})
	}
}

func (s *PostgresStore) mustQuery(sql string, args ...any) pgx.Rows {
	rows, err := s.runner().Query(context.Background(), sql, args...)
	if err != nil {
		panic(storeFailure{err: err})
	}
	return rows
}

func (s *PostgresStore) mustScanRow(row interface{ Scan(dest ...any) error }, dest ...any) {
	if err := row.Scan(dest...); err != nil {
		panic(storeFailure{err: err})
	}
}

func (s *PostgresStore) mustSQLC(err error) {
	if err != nil {
		panic(storeFailure{err: err})
	}
}

func normalizeStorePageLimit(limit int) int {
	if limit <= 0 {
		return 0
	}
	if limit > maxStorePageLimit {
		return maxStorePageLimit
	}
	return limit
}

func (s *PostgresStore) tryScanRow(row interface{ Scan(dest ...any) error }, dest ...any) bool {
	if err := row.Scan(dest...); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false
		}
		panic(storeFailure{err: err})
	}
	return true
}

func (s *PostgresStore) mustRows(rows pgx.Rows) {
	if err := rows.Err(); err != nil {
		panic(storeFailure{err: err})
	}
}

func uniqueStrings(values []string) []string {
	if len(values) == 0 {
		return nil
	}

	seen := make(map[string]struct{}, len(values))
	result := make([]string, 0, len(values))
	for _, value := range values {
		if value == "" {
			continue
		}
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
	}
	return result
}
