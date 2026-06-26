package store

import (
	"context"

	"kompleteflow/backend/internal/domain"
)

func (s *PostgresStore) CreateUser(user domain.User) {
	s.mustExec(
		`insert into users (
			id, username, display_name, email, avatar_storage_bucket, avatar_storage_path, avatar_url,
			created_at, updated_at
		) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		on conflict (id)
		do update set
			username = excluded.username,
			display_name = excluded.display_name,
			email = excluded.email,
			avatar_storage_bucket = excluded.avatar_storage_bucket,
			avatar_storage_path = excluded.avatar_storage_path,
			avatar_url = excluded.avatar_url,
			updated_at = excluded.updated_at`,
		user.ID,
		user.Username,
		user.DisplayName,
		user.Email,
		user.AvatarStorageBucket,
		user.AvatarStoragePath,
		user.AvatarURL,
		user.CreatedAt,
		user.UpdatedAt,
	)
}

func (s *PostgresStore) UpdateUser(user domain.User) {
	s.mustExec(
		`update users
		set username = $2,
			display_name = $3,
			email = $4,
			avatar_storage_bucket = $5,
			avatar_storage_path = $6,
			avatar_url = $7,
			updated_at = $8
		where id = $1`,
		user.ID,
		user.Username,
		user.DisplayName,
		user.Email,
		user.AvatarStorageBucket,
		user.AvatarStoragePath,
		user.AvatarURL,
		user.UpdatedAt,
	)
}

func (s *PostgresStore) ReassignUserID(oldID, newID string) bool {
	tag, err := s.runner().Exec(
		context.Background(),
		`update users
		set id = $2
		where id = $1`,
		oldID,
		newID,
	)
	if err != nil {
		panic(storeFailure{err: err})
	}
	return tag.RowsAffected() > 0
}

func (s *PostgresStore) UserByEmail(email string) (domain.User, bool) {
	return s.scanUser(
		s.runner().QueryRow(
			context.Background(),
			`select id, username, display_name, email, avatar_storage_bucket, avatar_storage_path, avatar_url,
				created_at, updated_at
			from users
			where email = $1`,
			email,
		),
	)
}

func (s *PostgresStore) User(id string) (domain.User, bool) {
	return s.scanUser(
		s.runner().QueryRow(
			context.Background(),
			`select id, username, display_name, email, avatar_storage_bucket, avatar_storage_path, avatar_url,
				created_at, updated_at
			from users
			where id = $1`,
			id,
		),
	)
}

func (s *PostgresStore) UsersPage(afterID string, limit int) []domain.User {
	limit = normalizeStorePageLimit(limit)
	if limit == 0 {
		return nil
	}

	rows := s.mustQuery(
		`select id, username, display_name, email, avatar_storage_bucket, avatar_storage_path, avatar_url,
			created_at, updated_at
		from users
		where id > $1
		order by id asc
		limit $2`,
		afterID,
		limit,
	)
	defer rows.Close()

	users := make([]domain.User, 0)
	for rows.Next() {
		user, ok := s.scanUser(rows)
		if ok {
			users = append(users, user)
		}
	}
	s.mustRows(rows)
	return users
}

func (s *PostgresStore) UsersByIDs(ids []string) map[string]domain.User {
	users := make(map[string]domain.User, len(ids))
	uniqueIDs := uniqueStrings(ids)
	if len(uniqueIDs) == 0 {
		return users
	}

	rows := s.mustQuery(
		`select id, username, display_name, email, avatar_storage_bucket, avatar_storage_path, avatar_url,
			created_at, updated_at
		from users
		where id = any($1)`,
		uniqueIDs,
	)
	defer rows.Close()

	for rows.Next() {
		user, ok := s.scanUser(rows)
		if ok {
			users[user.ID] = user
		}
	}
	s.mustRows(rows)
	return users
}

func (s *PostgresStore) scanUser(row interface{ Scan(dest ...any) error }) (domain.User, bool) {
	var user domain.User
	if !s.tryScanRow(
		row,
		&user.ID,
		&user.Username,
		&user.DisplayName,
		&user.Email,
		&user.AvatarStorageBucket,
		&user.AvatarStoragePath,
		&user.AvatarURL,
		&user.CreatedAt,
		&user.UpdatedAt,
	) {
		return domain.User{}, false
	}
	return user, true
}
