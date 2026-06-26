package app

import (
	"time"

	"kompleteflow/backend/internal/domain"
)

type Actor struct {
	User              domain.User
	ActiveCompanyID   string
	ActiveCompanyRole domain.CompanyRole
}

type CreateCompanyInput struct {
	Name string `json:"name"`
	Slug string `json:"slug"`
}

type CompanyMemberRoleInput struct {
	Role domain.CompanyRole `json:"role"`
}

type CompanyInvitationInput struct {
	Email      string             `json:"email"`
	Role       domain.CompanyRole `json:"role"`
	ProjectIDs []string           `json:"project_ids"`
}

type CompanyBulkInvitationInput struct {
	Emails     []string           `json:"emails"`
	Role       domain.CompanyRole `json:"role"`
	ProjectIDs []string           `json:"project_ids"`
}

type CompanyMembersPageInput struct {
	Limit  int64  `form:"limit"`
	Offset int64  `form:"offset"`
	Query  string `form:"query"`
}

type CompanyMembersPage struct {
	Members    []domain.CompanyMembership `json:"members"`
	TotalCount int64                      `json:"total_count"`
	Limit      int64                      `json:"limit"`
	Offset     int64                      `json:"offset"`
	NextOffset *int64                     `json:"next_offset,omitempty"`
}

type CompanyBulkInvitationFailure struct {
	Email string `json:"email"`
	Error string `json:"error"`
}

type CompanyBulkInvitationSummary struct {
	SubmittedCount int                            `json:"submitted_count"`
	UniqueCount    int                            `json:"unique_count"`
	InvitedCount   int                            `json:"invited_count"`
	PromotedCount  int                            `json:"promoted_count"`
	UnchangedCount int                            `json:"unchanged_count"`
	InvalidCount   int                            `json:"invalid_count"`
	FailedCount    int                            `json:"failed_count"`
	InvalidEmails  []string                       `json:"invalid_emails"`
	Failed         []CompanyBulkInvitationFailure `json:"failed"`
}

type CreateProjectInput struct {
	CompanyID   string  `json:"company_id"`
	Name        string  `json:"name"`
	KeyPrefix   string  `json:"key_prefix"`
	Description string  `json:"description"`
	OwnerUserID *string `json:"owner_user_id"`
}

type UpdateProjectInput struct {
	Name     OptionalString `json:"name"`
	Archived OptionalBool   `json:"archived"`
}

type ProjectMemberInput struct {
	UserID string             `json:"user_id"`
	Role   domain.ProjectRole `json:"role"`
}

type ProjectMemberRoleInput struct {
	Role domain.ProjectRole `json:"role"`
}

type ProjectInvitationInput struct {
	Email string             `json:"email"`
	Role  domain.ProjectRole `json:"role"`
}

type UpdateStagesInput struct {
	Stages []StageInput `json:"stages"`
}

type StageInput struct {
	ID       string               `json:"id"`
	Name     string               `json:"name"`
	Order    int                  `json:"order"`
	Category domain.StageCategory `json:"category"`
	WIPLimit *int                 `json:"wip_limit"`
}

type projectAccessContext struct {
	Project     domain.Project
	ProjectRole domain.ProjectRole
	CompanyRole domain.CompanyRole
}

type CreateItemInput struct {
	Title               string     `json:"title"`
	DescriptionJSON     string     `json:"description_json"`
	DescriptionText     string     `json:"description_text"`
	AssigneeUserID      *string    `json:"assignee_user_id"`
	AssigneeDisplayName *string    `json:"assignee_display_name"`
	StartTime           *time.Time `json:"start_time"`
	EndTime             *time.Time `json:"end_time"`
	Priority            string     `json:"priority"`
	Labels              []string   `json:"labels"`
	EstimatePoints      *int       `json:"estimate_points"`
	Blocked             bool       `json:"blocked"`
	BlockedReason       string     `json:"blocked_reason"`
}

type UpdateItemInput struct {
	Title               OptionalString      `json:"title"`
	DescriptionJSON     OptionalString      `json:"description_json"`
	DescriptionText     OptionalString      `json:"description_text"`
	AssigneeUserID      OptionalString      `json:"assignee_user_id"`
	AssigneeDisplayName OptionalString      `json:"assignee_display_name"`
	StartTime           OptionalTime        `json:"start_time"`
	EndTime             OptionalTime        `json:"end_time"`
	Priority            OptionalString      `json:"priority"`
	Labels              OptionalStringSlice `json:"labels"`
	EstimatePoints      OptionalInt         `json:"estimate_points"`
	Blocked             OptionalBool        `json:"blocked"`
	BlockedReason       OptionalString      `json:"blocked_reason"`
	StageID             OptionalString      `json:"stage_id"`
	Archived            OptionalBool        `json:"archived"`
}

type MoveItemInput struct {
	StageID      string  `json:"stage_id"`
	BeforeItemID *string `json:"before_item_id"`
}

type UploadAttachmentInput struct {
	FileName    string
	ContentType string
	SizeBytes   int64
	Data        []byte
	Source      string
}

type CommentInput struct {
	Body string `json:"body"`
}

type UpdateProfileInput struct {
	DisplayName OptionalString `json:"display_name"`
}

type UploadAvatarInput struct {
	FileName    string
	ContentType string
	SizeBytes   int64
	Data        []byte
}

type NotificationPreferencesInput struct {
	EmailEnabled                    *bool `json:"email_enabled,omitempty"`
	InviteEmails                    *bool `json:"invite_emails,omitempty"`
	AssignmentEmails                *bool `json:"assignment_emails,omitempty"`
	CommentEmails                   *bool `json:"comment_emails,omitempty"`
	AttachmentEmails                *bool `json:"attachment_emails,omitempty"`
	ProjectDigestEmails             *bool `json:"project_digest_emails,omitempty"`
	StageChangeEmails               *bool `json:"stage_change_emails,omitempty"`
	ManagedProjectAssignmentEmails  *bool `json:"managed_project_assignment_emails,omitempty"`
	ManagedProjectCommentEmails     *bool `json:"managed_project_comment_emails,omitempty"`
	ManagedProjectAttachmentEmails  *bool `json:"managed_project_attachment_emails,omitempty"`
	ManagedProjectStageChangeEmails *bool `json:"managed_project_stage_change_emails,omitempty"`
	ManagedProjectTaskUpdateEmails  *bool `json:"managed_project_task_update_emails,omitempty"`
	ManagedProjectAccessEmails      *bool `json:"managed_project_access_emails,omitempty"`
	ManagedProjectSettingsEmails    *bool `json:"managed_project_settings_emails,omitempty"`
	PushEnabled                     *bool `json:"push_enabled,omitempty"`
	InvitePush                      *bool `json:"invite_push,omitempty"`
	AssignmentPush                  *bool `json:"assignment_push,omitempty"`
	CommentPush                     *bool `json:"comment_push,omitempty"`
	AttachmentPush                  *bool `json:"attachment_push,omitempty"`
	StageChangePush                 *bool `json:"stage_change_push,omitempty"`
	ManagedProjectAssignmentPush    *bool `json:"managed_project_assignment_push,omitempty"`
	ManagedProjectCommentPush       *bool `json:"managed_project_comment_push,omitempty"`
	ManagedProjectAttachmentPush    *bool `json:"managed_project_attachment_push,omitempty"`
	ManagedProjectStageChangePush   *bool `json:"managed_project_stage_change_push,omitempty"`
	ManagedProjectTaskUpdatePush    *bool `json:"managed_project_task_update_push,omitempty"`
	ManagedProjectAccessPush        *bool `json:"managed_project_access_push,omitempty"`
	ManagedProjectSettingsPush      *bool `json:"managed_project_settings_push,omitempty"`
}

type DigestDeliveryInput struct {
	CompanyID string `json:"company_id"`
}

type PushTokenRegistrationInput struct {
	Token    string `json:"token"`
	Platform string `json:"platform"`
}

type PushTokenUnregistrationInput struct {
	Token string `json:"token"`
}

type CompanyWithRole struct {
	Company domain.Company     `json:"company"`
	Role    domain.CompanyRole `json:"role"`
}

type CompanyOverview struct {
	Projects []domain.Project       `json:"projects"`
	Reports  []domain.ProjectReport `json:"reports"`
}

type SessionBootstrap struct {
	User                  domain.User                    `json:"user"`
	Companies             []CompanyWithRole              `json:"companies"`
	ActiveCompanyID       *string                        `json:"active_company_id"`
	ActiveCompanyOverview *CompanyOverview               `json:"active_company_overview"`
	NotificationPrefs     domain.NotificationPreferences `json:"notification_preferences"`
}

type ShareInput struct {
	IncludeDescription bool   `json:"include_description"`
	Expiry             string `json:"expiry"`
}
