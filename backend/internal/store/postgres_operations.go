package store

import (
	"database/sql"

	"kompleteflow/backend/internal/domain"
)

func (s *PostgresStore) AddOperationRun(run domain.OperationRun) {
	s.mustExec(
		`insert into operation_runs (
			id, company_id, scope, kind, status, project_id, project_name, actor_id, recipient_email,
			format, file_name, subject, project_count, item_count, overdue_count, completion_pct,
			error_message, created_at
		) values (
			$1, $2, $3, $4, $5, $6, $7, $8, $9,
			$10, $11, $12, $13, $14, $15, $16,
			$17, $18
		)`,
		run.ID,
		run.CompanyID,
		run.Scope,
		run.Kind,
		run.Status,
		run.ProjectID,
		run.ProjectName,
		run.ActorID,
		run.RecipientEmail,
		run.Format,
		run.FileName,
		run.Subject,
		run.ProjectCount,
		run.ItemCount,
		run.OverdueCount,
		run.CompletionPct,
		run.ErrorMessage,
		run.CreatedAt,
	)
}

func (s *PostgresStore) OperationRuns(companyID string) []domain.OperationRun {
	rows := s.mustQuery(
		`select id, company_id, scope, kind, status, project_id, project_name, actor_id, recipient_email,
			format, file_name, subject, project_count, item_count, overdue_count, completion_pct,
			error_message, created_at
		from operation_runs
		where company_id = $1
		order by created_at desc, id desc`,
		companyID,
	)
	defer rows.Close()

	var runs []domain.OperationRun
	for rows.Next() {
		run, ok := s.scanOperationRun(rows)
		if ok {
			runs = append(runs, run)
		}
	}
	s.mustRows(rows)
	return runs
}

func (s *PostgresStore) scanOperationRun(row interface{ Scan(dest ...any) error }) (domain.OperationRun, bool) {
	var (
		run           domain.OperationRun
		projectID     sql.NullString
		projectName   sql.NullString
		recipient     sql.NullString
		format        sql.NullString
		fileName      sql.NullString
		subject       sql.NullString
		projectCount  sql.NullInt32
		itemCount     sql.NullInt32
		overdueCount  sql.NullInt32
		completionPct sql.NullInt32
		errorMessage  sql.NullString
	)
	if !s.tryScanRow(
		row,
		&run.ID,
		&run.CompanyID,
		&run.Scope,
		&run.Kind,
		&run.Status,
		&projectID,
		&projectName,
		&run.ActorID,
		&recipient,
		&format,
		&fileName,
		&subject,
		&projectCount,
		&itemCount,
		&overdueCount,
		&completionPct,
		&errorMessage,
		&run.CreatedAt,
	) {
		return domain.OperationRun{}, false
	}
	if projectID.Valid {
		run.ProjectID = &projectID.String
	}
	if projectName.Valid {
		run.ProjectName = &projectName.String
	}
	if recipient.Valid {
		run.RecipientEmail = &recipient.String
	}
	if format.Valid {
		run.Format = &format.String
	}
	if fileName.Valid {
		run.FileName = &fileName.String
	}
	if subject.Valid {
		run.Subject = &subject.String
	}
	if projectCount.Valid {
		value := int(projectCount.Int32)
		run.ProjectCount = &value
	}
	if itemCount.Valid {
		value := int(itemCount.Int32)
		run.ItemCount = &value
	}
	if overdueCount.Valid {
		value := int(overdueCount.Int32)
		run.OverdueCount = &value
	}
	if completionPct.Valid {
		value := int(completionPct.Int32)
		run.CompletionPct = &value
	}
	if errorMessage.Valid {
		run.ErrorMessage = &errorMessage.String
	}
	return run, true
}
