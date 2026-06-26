package store

import (
	"context"
	"database/sql"
	"encoding/json"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/store/sqlcdb"
)

func (s *PostgresStore) AddAttachment(attachment domain.Attachment) {
	source := attachment.Source
	if source == "" {
		source = domain.AttachmentSourceDirect
	}
	s.mustExec(
		`insert into attachments (
			id, project_id, work_item_id, file_name, content_type, size_bytes,
			source, storage_bucket, storage_path, public_url, uploaded_by, created_at
		) values (
			$1, $2, $3, $4, $5, $6,
			$7, $8, $9, $10, $11, $12
		)`,
		attachment.ID,
		attachment.ProjectID,
		attachment.WorkItemID,
		attachment.FileName,
		attachment.ContentType,
		attachment.SizeBytes,
		source,
		attachment.StorageBucket,
		attachment.StoragePath,
		attachment.PublicURL,
		attachment.UploadedBy,
		attachment.CreatedAt,
	)
}

func (s *PostgresStore) Attachments(projectID string) []domain.Attachment {
	rows := s.mustQuery(
		`select id, project_id, work_item_id, file_name, content_type, size_bytes,
			source, storage_bucket, storage_path, public_url, uploaded_by, created_at
		from attachments
		where project_id = $1
		order by created_at asc`,
		projectID,
	)
	defer rows.Close()

	var attachments []domain.Attachment
	for rows.Next() {
		var attachment domain.Attachment
		s.mustScanRow(
			rows,
			&attachment.ID,
			&attachment.ProjectID,
			&attachment.WorkItemID,
			&attachment.FileName,
			&attachment.ContentType,
			&attachment.SizeBytes,
			&attachment.Source,
			&attachment.StorageBucket,
			&attachment.StoragePath,
			&attachment.PublicURL,
			&attachment.UploadedBy,
			&attachment.CreatedAt,
		)
		attachments = append(attachments, attachment)
	}
	s.mustRows(rows)
	return attachments
}

func (s *PostgresStore) DeleteAttachment(projectID, itemID, attachmentID string) bool {
	commandTag, err := s.runner().Exec(
		context.Background(),
		`delete from attachments
		where project_id = $1 and work_item_id = $2 and id = $3`,
		projectID,
		itemID,
		attachmentID,
	)
	if err != nil {
		panic(storeFailure{err: err})
	}
	return commandTag.RowsAffected() > 0
}

func (s *PostgresStore) AddComment(comment domain.Comment) {
	s.mustExec(
		`insert into comments (id, project_id, work_item_id, author_id, body, created_at)
		values ($1, $2, $3, $4, $5, $6)`,
		comment.ID,
		comment.ProjectID,
		comment.WorkItemID,
		comment.AuthorID,
		comment.Body,
		comment.CreatedAt,
	)
}

func (s *PostgresStore) Comments(projectID string) []domain.Comment {
	rows := s.mustQuery(
		`select id, project_id, work_item_id, author_id, body, created_at
		from comments
		where project_id = $1
		order by created_at asc`,
		projectID,
	)
	defer rows.Close()

	var comments []domain.Comment
	for rows.Next() {
		var comment domain.Comment
		s.mustScanRow(rows, &comment.ID, &comment.ProjectID, &comment.WorkItemID, &comment.AuthorID, &comment.Body, &comment.CreatedAt)
		comments = append(comments, comment)
	}
	s.mustRows(rows)
	return comments
}

func (s *PostgresStore) AddActivity(event domain.ActivityEvent) {
	payload, err := marshalJSONParam(event.Payload)
	if err != nil {
		panic(storeFailure{err: err})
	}
	var projectID *string
	if event.ProjectID != "" {
		projectID = &event.ProjectID
	}
	s.mustSQLC(s.queries().CreateActivityEvent(context.Background(), sqlcdb.CreateActivityEventParams{
		ID:         event.ID,
		Scope:      event.Scope,
		CompanyID:  event.CompanyID,
		ProjectID:  projectID,
		WorkItemID: event.WorkItemID,
		ActorID:    event.ActorID,
		Kind:       event.Kind,
		Payload:    payload,
		CreatedAt:  toPGTimestamptz(event.CreatedAt),
	}))
}

func (s *PostgresStore) Activity(projectID string) []domain.ActivityEvent {
	rows := s.mustQuery(
		`select id, scope, company_id, project_id, work_item_id, actor_id, kind, payload, created_at
		from activity_events
		where project_id = $1
		order by created_at asc`,
		projectID,
	)
	defer rows.Close()

	var events []domain.ActivityEvent
	for rows.Next() {
		event, ok := s.scanActivity(rows)
		if ok {
			events = append(events, event)
		}
	}
	s.mustRows(rows)
	return events
}

func (s *PostgresStore) ActivitiesByScope(companyID string, projectIDs []string) []domain.ActivityEvent {
	ids := uniqueStrings(projectIDs)
	rows := s.mustQuery(
		`select id, scope, company_id, project_id, work_item_id, actor_id, kind, payload, created_at
		from activity_events
		where (scope = 'company' and company_id = $1)
		   or (project_id = any($2))
		order by created_at asc`,
		companyID,
		ids,
	)
	defer rows.Close()

	var events []domain.ActivityEvent
	for rows.Next() {
		event, ok := s.scanActivity(rows)
		if ok {
			events = append(events, event)
		}
	}
	s.mustRows(rows)
	return events
}

func (s *PostgresStore) scanActivity(row interface{ Scan(dest ...any) error }) (domain.ActivityEvent, bool) {
	var event domain.ActivityEvent
	var projectID sql.NullString
	var payload []byte
	if !s.tryScanRow(
		row,
		&event.ID,
		&event.Scope,
		&event.CompanyID,
		&projectID,
		&event.WorkItemID,
		&event.ActorID,
		&event.Kind,
		&payload,
		&event.CreatedAt,
	) {
		return domain.ActivityEvent{}, false
	}
	if projectID.Valid {
		event.ProjectID = projectID.String
	}
	if len(payload) == 0 {
		event.Payload = map[string]any{}
		return event, true
	}
	if err := json.Unmarshal(payload, &event.Payload); err != nil {
		panic(storeFailure{err: err})
	}
	return event, true
}
