package store

import (
	"context"
	"time"

	"kompleteflow/backend/internal/domain"
)

func (s *PostgresStore) SetNotificationPreferences(preferences domain.NotificationPreferences) {
	s.mustExec(
		`insert into notification_preferences (
			user_id, email_enabled, invite_emails, assignment_emails, comment_emails, attachment_emails, project_digest_emails,
			stage_change_emails, managed_project_assignment_emails, managed_project_comment_emails, managed_project_attachment_emails,
			managed_project_stage_change_emails, managed_project_task_update_emails, managed_project_access_emails,
			managed_project_settings_emails, push_enabled, invite_push, assignment_push, comment_push, attachment_push, stage_change_push,
			managed_project_assignment_push, managed_project_comment_push, managed_project_attachment_push,
			managed_project_stage_change_push, managed_project_task_update_push, managed_project_access_push,
			managed_project_settings_push,
			updated_at
		) values (
			$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
			$21, $22, $23, $24, $25, $26, $27, $28, $29
		)
		on conflict (user_id)
		do update set
			email_enabled = excluded.email_enabled,
			invite_emails = excluded.invite_emails,
			assignment_emails = excluded.assignment_emails,
			comment_emails = excluded.comment_emails,
			attachment_emails = excluded.attachment_emails,
			project_digest_emails = excluded.project_digest_emails,
			stage_change_emails = excluded.stage_change_emails,
			managed_project_assignment_emails = excluded.managed_project_assignment_emails,
			managed_project_comment_emails = excluded.managed_project_comment_emails,
			managed_project_attachment_emails = excluded.managed_project_attachment_emails,
			managed_project_stage_change_emails = excluded.managed_project_stage_change_emails,
			managed_project_task_update_emails = excluded.managed_project_task_update_emails,
			managed_project_access_emails = excluded.managed_project_access_emails,
			managed_project_settings_emails = excluded.managed_project_settings_emails,
			push_enabled = excluded.push_enabled,
			invite_push = excluded.invite_push,
			assignment_push = excluded.assignment_push,
			comment_push = excluded.comment_push,
			attachment_push = excluded.attachment_push,
			stage_change_push = excluded.stage_change_push,
			managed_project_assignment_push = excluded.managed_project_assignment_push,
			managed_project_comment_push = excluded.managed_project_comment_push,
			managed_project_attachment_push = excluded.managed_project_attachment_push,
			managed_project_stage_change_push = excluded.managed_project_stage_change_push,
			managed_project_task_update_push = excluded.managed_project_task_update_push,
			managed_project_access_push = excluded.managed_project_access_push,
			managed_project_settings_push = excluded.managed_project_settings_push,
			updated_at = excluded.updated_at`,
		preferences.UserID,
		preferences.EmailEnabled,
		preferences.InviteEmails,
		preferences.AssignmentEmails,
		preferences.CommentEmails,
		preferences.AttachmentEmails,
		preferences.ProjectDigestEmails,
		preferences.StageChangeEmails,
		preferences.ManagedProjectAssignmentEmails,
		preferences.ManagedProjectCommentEmails,
		preferences.ManagedProjectAttachmentEmails,
		preferences.ManagedProjectStageChangeEmails,
		preferences.ManagedProjectTaskUpdateEmails,
		preferences.ManagedProjectAccessEmails,
		preferences.ManagedProjectSettingsEmails,
		preferences.PushEnabled,
		preferences.InvitePush,
		preferences.AssignmentPush,
		preferences.CommentPush,
		preferences.AttachmentPush,
		preferences.StageChangePush,
		preferences.ManagedProjectAssignmentPush,
		preferences.ManagedProjectCommentPush,
		preferences.ManagedProjectAttachmentPush,
		preferences.ManagedProjectStageChangePush,
		preferences.ManagedProjectTaskUpdatePush,
		preferences.ManagedProjectAccessPush,
		preferences.ManagedProjectSettingsPush,
		preferences.UpdatedAt,
	)
}

func (s *PostgresStore) NotificationPreferences(userID string) (domain.NotificationPreferences, bool) {
	row := s.runner().QueryRow(
		context.Background(),
		`select user_id, email_enabled, invite_emails, assignment_emails, comment_emails, attachment_emails, project_digest_emails,
			stage_change_emails, managed_project_assignment_emails, managed_project_comment_emails, managed_project_attachment_emails,
			managed_project_stage_change_emails, managed_project_task_update_emails, managed_project_access_emails,
			managed_project_settings_emails, push_enabled, invite_push, assignment_push, comment_push, attachment_push, stage_change_push,
			managed_project_assignment_push, managed_project_comment_push, managed_project_attachment_push,
			managed_project_stage_change_push, managed_project_task_update_push, managed_project_access_push,
			managed_project_settings_push,
			updated_at
		from notification_preferences
		where user_id = $1`,
		userID,
	)
	var preferences domain.NotificationPreferences
	if !s.tryScanRow(
		row,
		&preferences.UserID,
		&preferences.EmailEnabled,
		&preferences.InviteEmails,
		&preferences.AssignmentEmails,
		&preferences.CommentEmails,
		&preferences.AttachmentEmails,
		&preferences.ProjectDigestEmails,
		&preferences.StageChangeEmails,
		&preferences.ManagedProjectAssignmentEmails,
		&preferences.ManagedProjectCommentEmails,
		&preferences.ManagedProjectAttachmentEmails,
		&preferences.ManagedProjectStageChangeEmails,
		&preferences.ManagedProjectTaskUpdateEmails,
		&preferences.ManagedProjectAccessEmails,
		&preferences.ManagedProjectSettingsEmails,
		&preferences.PushEnabled,
		&preferences.InvitePush,
		&preferences.AssignmentPush,
		&preferences.CommentPush,
		&preferences.AttachmentPush,
		&preferences.StageChangePush,
		&preferences.ManagedProjectAssignmentPush,
		&preferences.ManagedProjectCommentPush,
		&preferences.ManagedProjectAttachmentPush,
		&preferences.ManagedProjectStageChangePush,
		&preferences.ManagedProjectTaskUpdatePush,
		&preferences.ManagedProjectAccessPush,
		&preferences.ManagedProjectSettingsPush,
		&preferences.UpdatedAt,
	) {
		return domain.NotificationPreferences{}, false
	}
	return preferences, true
}

func (s *PostgresStore) UpsertPushToken(token domain.PushToken) {
	s.mustExec(
		`insert into notification_push_tokens (
			token, user_id, platform, enabled, created_at, updated_at, last_seen_at
		) values (
			$1, $2, $3, $4, $5, $6, $7
		)
		on conflict (token)
		do update set
			user_id = excluded.user_id,
			platform = excluded.platform,
			enabled = excluded.enabled,
			updated_at = excluded.updated_at,
			last_seen_at = excluded.last_seen_at`,
		token.Token,
		token.UserID,
		token.Platform,
		token.Enabled,
		token.CreatedAt,
		token.UpdatedAt,
		token.LastSeenAt,
	)
}

func (s *PostgresStore) DeletePushToken(userID, token string) bool {
	tag, err := s.runner().Exec(
		context.Background(),
		`delete from notification_push_tokens
		where user_id = $1 and token = $2`,
		userID,
		token,
	)
	if err != nil {
		panic(storeFailure{err: err})
	}
	return tag.RowsAffected() > 0
}

func (s *PostgresStore) PushTokensForUser(userID string) []domain.PushToken {
	rows := s.mustQuery(
		`select token, user_id, platform, enabled, created_at, updated_at, last_seen_at
		from notification_push_tokens
		where user_id = $1 and enabled = true
		order by updated_at desc, token`,
		userID,
	)
	defer rows.Close()

	tokens := make([]domain.PushToken, 0)
	for rows.Next() {
		var token domain.PushToken
		if err := rows.Scan(
			&token.Token,
			&token.UserID,
			&token.Platform,
			&token.Enabled,
			&token.CreatedAt,
			&token.UpdatedAt,
			&token.LastSeenAt,
		); err != nil {
			panic(storeFailure{err: err})
		}
		tokens = append(tokens, token)
	}
	s.mustRows(rows)
	return tokens
}

func (s *PostgresStore) SetPushTokenEnabled(token string, enabled bool, updatedAt time.Time) bool {
	tag, err := s.runner().Exec(
		context.Background(),
		`update notification_push_tokens
		set enabled = $2, updated_at = $3
		where token = $1`,
		token,
		enabled,
		updatedAt,
	)
	if err != nil {
		panic(storeFailure{err: err})
	}
	return tag.RowsAffected() > 0
}
