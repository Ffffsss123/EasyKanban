package store

import (
	"context"

	"kompleteflow/backend/internal/domain"
)

func (s *PostgresStore) NextWorkItemKey(project domain.Project) string {
	var sequence int
	s.mustScanRow(
		s.runner().QueryRow(
			context.Background(),
			`update projects
			set item_sequence = item_sequence + 1,
				updated_at = now()
			where id = $1
			returning item_sequence`,
			project.ID,
		),
		&sequence,
	)
	return domain.NewWorkItemKey(project.KeyPrefix, sequence)
}

func (s *PostgresStore) PutItem(item domain.WorkItem) {
	s.mustExec(
		`insert into work_items (
			id, project_id, item_key, title, description_json, description_text,
			creator_user_id, assignee_user_id, assignee_display_name, stage_id, start_time, end_time,
			priority, labels, estimate_points, blocked, blocked_reason, progress, sort_order, archived_at, created_at, updated_at
		) values (
			$1, $2, $3, $4, $5, $6,
			$7, $8, $9, $10, $11, $12,
			$13, $14, $15, $16, $17, $18, $19, $20, $21, $22
		)
		on conflict (id)
		do update set
			title = excluded.title,
			description_json = excluded.description_json,
			description_text = excluded.description_text,
			assignee_user_id = excluded.assignee_user_id,
			assignee_display_name = excluded.assignee_display_name,
			stage_id = excluded.stage_id,
			start_time = excluded.start_time,
			end_time = excluded.end_time,
			priority = excluded.priority,
			labels = excluded.labels,
			estimate_points = excluded.estimate_points,
			blocked = excluded.blocked,
			blocked_reason = excluded.blocked_reason,
			progress = excluded.progress,
			sort_order = excluded.sort_order,
			archived_at = excluded.archived_at,
			updated_at = excluded.updated_at`,
		item.ID,
		item.ProjectID,
		item.Key,
		item.Title,
		item.DescriptionJSON,
		item.DescriptionText,
		item.CreatorUserID,
		item.AssigneeUserID,
		item.AssigneeDisplayName,
		item.StageID,
		item.StartTime,
		item.EndTime,
		item.Priority,
		item.Labels,
		item.EstimatePoints,
		item.Blocked,
		item.BlockedReason,
		item.Progress,
		item.SortOrder,
		item.ArchivedAt,
		item.CreatedAt,
		item.UpdatedAt,
	)
}

func (s *PostgresStore) DeleteItem(projectID, itemID string) bool {
	commandTag, err := s.runner().Exec(
		context.Background(),
		`delete from work_items
		where project_id = $1 and id = $2`,
		projectID,
		itemID,
	)
	if err != nil {
		panic(storeFailure{err: err})
	}
	return commandTag.RowsAffected() > 0
}

func (s *PostgresStore) Item(projectID, itemID string) (domain.WorkItem, bool) {
	return s.scanWorkItem(
		s.runner().QueryRow(
			context.Background(),
			`select id, project_id, item_key, title, description_json, description_text,
				creator_user_id, assignee_user_id, assignee_display_name, stage_id, start_time, end_time,
				priority, labels, estimate_points, blocked, blocked_reason, progress, sort_order, archived_at, created_at, updated_at
			from work_items
			where project_id = $1 and id = $2`,
			projectID,
			itemID,
		),
	)
}

func (s *PostgresStore) Items(projectID string) []domain.WorkItem {
	rows := s.mustQuery(
		`select id, project_id, item_key, title, description_json, description_text,
			creator_user_id, assignee_user_id, assignee_display_name, stage_id, start_time, end_time,
			priority, labels, estimate_points, blocked, blocked_reason, progress, sort_order, archived_at, created_at, updated_at
		from work_items
		where project_id = $1
		order by stage_id asc, sort_order asc, created_at asc, id asc`,
		projectID,
	)
	defer rows.Close()

	var items []domain.WorkItem
	for rows.Next() {
		item, ok := s.scanWorkItem(rows)
		if ok {
			items = append(items, item)
		}
	}
	s.mustRows(rows)
	return items
}

func (s *PostgresStore) ItemsByProjectIDs(projectIDs []string) map[string][]domain.WorkItem {
	result := make(map[string][]domain.WorkItem, len(projectIDs))
	ids := uniqueStrings(projectIDs)
	if len(ids) == 0 {
		return result
	}

	rows := s.mustQuery(
		`select id, project_id, item_key, title, description_json, description_text,
			creator_user_id, assignee_user_id, assignee_display_name, stage_id, start_time, end_time,
			priority, labels, estimate_points, blocked, blocked_reason, progress, sort_order, archived_at, created_at, updated_at
		from work_items
		where project_id = any($1)
		order by project_id, stage_id asc, sort_order asc, created_at asc, id asc`,
		ids,
	)
	defer rows.Close()

	for rows.Next() {
		item, ok := s.scanWorkItem(rows)
		if ok {
			result[item.ProjectID] = append(result[item.ProjectID], item)
		}
	}
	s.mustRows(rows)
	return result
}

func (s *PostgresStore) scanWorkItem(row interface{ Scan(dest ...any) error }) (domain.WorkItem, bool) {
	var item domain.WorkItem
	var labels []string
	if !s.tryScanRow(
		row,
		&item.ID,
		&item.ProjectID,
		&item.Key,
		&item.Title,
		&item.DescriptionJSON,
		&item.DescriptionText,
		&item.CreatorUserID,
		&item.AssigneeUserID,
		&item.AssigneeDisplayName,
		&item.StageID,
		&item.StartTime,
		&item.EndTime,
		&item.Priority,
		&labels,
		&item.EstimatePoints,
		&item.Blocked,
		&item.BlockedReason,
		&item.Progress,
		&item.SortOrder,
		&item.ArchivedAt,
		&item.CreatedAt,
		&item.UpdatedAt,
	) {
		return domain.WorkItem{}, false
	}
	item.Labels = labels
	return item, true
}
