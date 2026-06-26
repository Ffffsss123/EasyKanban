package domain

import (
	"fmt"
	"strings"
	"time"
)

type NotificationPreferences struct {
	UserID                          string    `json:"user_id"`
	EmailEnabled                    bool      `json:"email_enabled"`
	InviteEmails                    bool      `json:"invite_emails"`
	AssignmentEmails                bool      `json:"assignment_emails"`
	CommentEmails                   bool      `json:"comment_emails"`
	AttachmentEmails                bool      `json:"attachment_emails"`
	ProjectDigestEmails             bool      `json:"project_digest_emails"`
	StageChangeEmails               bool      `json:"stage_change_emails"`
	ManagedProjectAssignmentEmails  bool      `json:"managed_project_assignment_emails"`
	ManagedProjectCommentEmails     bool      `json:"managed_project_comment_emails"`
	ManagedProjectAttachmentEmails  bool      `json:"managed_project_attachment_emails"`
	ManagedProjectStageChangeEmails bool      `json:"managed_project_stage_change_emails"`
	ManagedProjectTaskUpdateEmails  bool      `json:"managed_project_task_update_emails"`
	ManagedProjectAccessEmails      bool      `json:"managed_project_access_emails"`
	ManagedProjectSettingsEmails    bool      `json:"managed_project_settings_emails"`
	PushEnabled                     bool      `json:"push_enabled"`
	InvitePush                      bool      `json:"invite_push"`
	AssignmentPush                  bool      `json:"assignment_push"`
	CommentPush                     bool      `json:"comment_push"`
	AttachmentPush                  bool      `json:"attachment_push"`
	StageChangePush                 bool      `json:"stage_change_push"`
	ManagedProjectAssignmentPush    bool      `json:"managed_project_assignment_push"`
	ManagedProjectCommentPush       bool      `json:"managed_project_comment_push"`
	ManagedProjectAttachmentPush    bool      `json:"managed_project_attachment_push"`
	ManagedProjectStageChangePush   bool      `json:"managed_project_stage_change_push"`
	ManagedProjectTaskUpdatePush    bool      `json:"managed_project_task_update_push"`
	ManagedProjectAccessPush        bool      `json:"managed_project_access_push"`
	ManagedProjectSettingsPush      bool      `json:"managed_project_settings_push"`
	UpdatedAt                       time.Time `json:"updated_at"`
}

func NotificationKindEnabled(preferences NotificationPreferences, kind string) bool {
	switch kind {
	case "assignment":
		return preferences.AssignmentEmails
	case "comment":
		return preferences.CommentEmails
	case "attachment":
		return preferences.AttachmentEmails
	case "stage_change":
		return preferences.StageChangeEmails
	default:
		return false
	}
}

func PushNotificationKindEnabled(preferences NotificationPreferences, kind string) bool {
	switch kind {
	case "invite":
		return preferences.InvitePush
	case "assignment":
		return preferences.AssignmentPush
	case "comment":
		return preferences.CommentPush
	case "attachment":
		return preferences.AttachmentPush
	case "stage_change":
		return preferences.StageChangePush
	default:
		return false
	}
}

func ManagedProjectNotificationKindEnabled(preferences NotificationPreferences, kind string) bool {
	switch kind {
	case "assignment":
		return preferences.ManagedProjectAssignmentEmails
	case "comment":
		return preferences.ManagedProjectCommentEmails
	case "attachment":
		return preferences.ManagedProjectAttachmentEmails
	case "stage_change":
		return preferences.ManagedProjectStageChangeEmails
	case "task_update":
		return preferences.ManagedProjectTaskUpdateEmails
	case "access":
		return preferences.ManagedProjectAccessEmails
	case "settings":
		return preferences.ManagedProjectSettingsEmails
	default:
		return false
	}
}

func ManagedProjectPushNotificationKindEnabled(preferences NotificationPreferences, kind string) bool {
	switch kind {
	case "assignment":
		return preferences.ManagedProjectAssignmentPush
	case "comment":
		return preferences.ManagedProjectCommentPush
	case "attachment":
		return preferences.ManagedProjectAttachmentPush
	case "stage_change":
		return preferences.ManagedProjectStageChangePush
	case "task_update":
		return preferences.ManagedProjectTaskUpdatePush
	case "access":
		return preferences.ManagedProjectAccessPush
	case "settings":
		return preferences.ManagedProjectSettingsPush
	default:
		return false
	}
}

type PushToken struct {
	Token      string    `json:"token"`
	UserID     string    `json:"user_id"`
	Platform   string    `json:"platform"`
	Enabled    bool      `json:"enabled"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
	LastSeenAt time.Time `json:"last_seen_at"`
}

func BuildNotificationSubject(kind string, project Project, item WorkItem) string {
	switch kind {
	case "assignment":
		return fmt.Sprintf("%s was assigned to you in %s", item.Key, project.Name)
	case "attachment":
		return fmt.Sprintf("%s received a new attachment in %s", item.Key, project.Name)
	case "stage_change":
		return fmt.Sprintf("%s moved to %s in %s", item.Key, fallbackString(item.StageID, "another stage"), project.Name)
	default:
		return fmt.Sprintf("%s has a new comment in %s", item.Key, project.Name)
	}
}

func BuildProjectInviteBody(recipient User, project Project, role ProjectRole) string {
	return strings.TrimSpace(fmt.Sprintf(
		"%s\n\nYou were added to a project in KompleteFlow.\n\nProject: %s\nRole: %s\nProject key: %s",
		EmailGreeting(recipient),
		project.Name,
		ProjectRoleLabel(role),
		project.KeyPrefix,
	))
}

func BuildNotificationBody(kind string, project Project, item WorkItem, actor, recipient User, detail string) string {
	actorLabel := EmailPersonLabel(actor, "A teammate")
	switch kind {
	case "assignment":
		return strings.TrimSpace(fmt.Sprintf(
			"%s\n\n%s assigned you a task in KompleteFlow.\n\nProject: %s\nTask: %s (%s)",
			EmailGreeting(recipient),
			actorLabel,
			project.Name,
			item.Title,
			item.Key,
		))
	case "attachment":
		return strings.TrimSpace(fmt.Sprintf(
			"%s\n\n%s uploaded a new attachment in KompleteFlow.\n\nProject: %s\nItem: %s (%s)\nAttachment: %s",
			EmailGreeting(recipient),
			actorLabel,
			project.Name,
			item.Title,
			item.Key,
			fallbackString(strings.TrimSpace(detail), "Attachment"),
		))
	case "stage_change":
		return strings.TrimSpace(fmt.Sprintf(
			"%s\n\n%s moved a task in KompleteFlow.\n\nProject: %s\nItem: %s (%s)\nNew stage: %s",
			EmailGreeting(recipient),
			actorLabel,
			project.Name,
			item.Title,
			item.Key,
			fallbackString(strings.TrimSpace(detail), "New stage"),
		))
	default:
		return strings.TrimSpace(fmt.Sprintf(
			"%s\n\n%s added a new comment in KompleteFlow.\n\nProject: %s\nItem: %s (%s)\n\nComment:\n%s",
			EmailGreeting(recipient),
			actorLabel,
			project.Name,
			item.Title,
			item.Key,
			strings.TrimSpace(detail),
		))
	}
}

func BuildPushNotificationBody(kind string, project Project, item WorkItem, actor User, detail string) string {
	actorLabel := EmailPersonLabel(actor, "A teammate")
	switch kind {
	case "assignment":
		return fmt.Sprintf("%s assigned you %s in %s", actorLabel, item.Key, project.Name)
	case "attachment":
		return fmt.Sprintf("%s uploaded %s to %s", actorLabel, fallbackString(strings.TrimSpace(detail), "an attachment"), item.Key)
	case "stage_change":
		return fmt.Sprintf("%s moved %s to %s", actorLabel, item.Key, fallbackString(strings.TrimSpace(detail), "a new stage"))
	default:
		return fmt.Sprintf("%s commented on %s in %s", actorLabel, item.Key, project.Name)
	}
}

func BuildManagedProjectNotificationSubject(kind, eventKind string, project Project, item *WorkItem, detail string) string {
	itemLabel := managedProjectItemLabel(item)
	switch kind {
	case "assignment":
		if itemLabel != "" {
			return fmt.Sprintf("%s assignment changed in %s", itemLabel, project.Name)
		}
		return fmt.Sprintf("Task assignment changed in %s", project.Name)
	case "comment":
		if itemLabel != "" {
			return fmt.Sprintf("%s has a new comment in %s", itemLabel, project.Name)
		}
		return fmt.Sprintf("A task has a new comment in %s", project.Name)
	case "attachment":
		if itemLabel != "" {
			return fmt.Sprintf("%s attachment changed in %s", itemLabel, project.Name)
		}
		return fmt.Sprintf("A task attachment changed in %s", project.Name)
	case "stage_change":
		if itemLabel != "" {
			return fmt.Sprintf("%s moved to %s in %s", itemLabel, fallbackString(strings.TrimSpace(detail), "another stage"), project.Name)
		}
		return fmt.Sprintf("A task moved in %s", project.Name)
	case "access":
		return fmt.Sprintf("Project access changed in %s", project.Name)
	case "settings":
		return fmt.Sprintf("Project settings changed in %s", project.Name)
	default:
		if itemLabel != "" {
			return fmt.Sprintf("%s activity in %s", itemLabel, project.Name)
		}
		return fmt.Sprintf("%s activity in %s", managedProjectActivityLabel(kind, eventKind), project.Name)
	}
}

func BuildManagedProjectNotificationBody(kind, eventKind string, project Project, item *WorkItem, actor, recipient User, detail string) string {
	lines := []string{
		EmailGreeting(recipient),
		"",
		fmt.Sprintf("%s in a project you manage.", managedProjectActivitySentence(kind, eventKind, actor)),
		"",
		fmt.Sprintf("Project: %s", project.Name),
		fmt.Sprintf("Activity: %s", managedProjectActivityLabel(kind, eventKind)),
	}
	if item != nil {
		lines = append(lines, fmt.Sprintf("Item: %s (%s)", item.Title, item.Key))
	}
	if trimmedDetail := strings.TrimSpace(detail); trimmedDetail != "" {
		lines = append(lines, fmt.Sprintf("Detail: %s", trimmedDetail))
	}
	return strings.TrimSpace(strings.Join(lines, "\n"))
}

func BuildManagedProjectPushNotificationBody(kind, eventKind string, project Project, item *WorkItem, actor User, detail string) string {
	actorLabel := EmailPersonLabel(actor, "A teammate")
	itemLabel := managedProjectItemLabel(item)
	activityLabel := strings.ToLower(managedProjectActivityLabel(kind, eventKind))
	switch {
	case kind == "stage_change" && itemLabel != "":
		return fmt.Sprintf("%s moved %s to %s", actorLabel, itemLabel, fallbackString(strings.TrimSpace(detail), "a new stage"))
	case itemLabel != "":
		return fmt.Sprintf("%s: %s on %s", project.Name, activityLabel, itemLabel)
	default:
		return fmt.Sprintf("%s: %s", project.Name, activityLabel)
	}
}

func managedProjectItemLabel(item *WorkItem) string {
	if item == nil {
		return ""
	}
	return fallbackString(strings.TrimSpace(item.Key), "Task")
}

func managedProjectActivitySentence(kind, eventKind string, actor User) string {
	return fmt.Sprintf("%s recorded %s", EmailPersonLabel(actor, "A teammate"), strings.ToLower(managedProjectActivityLabel(kind, eventKind)))
}

func managedProjectActivityLabel(kind, eventKind string) string {
	switch kind {
	case "assignment":
		return "Task assignment"
	case "comment":
		return "Task comment"
	case "attachment":
		if eventKind == "attachment.deleted" {
			return "Attachment deleted"
		}
		return "Attachment uploaded"
	case "stage_change":
		return "Stage change"
	case "access":
		switch eventKind {
		case "project.member.added":
			return "Member added"
		case "project.member.role.updated":
			return "Member role changed"
		case "project.member.removed":
			return "Member removed"
		case "project.invitation.created", "project.invitation.bulk_created":
			return "Project invitation"
		case "project.invitation.accepted":
			return "Project invitation accepted"
		case "share.created":
			return "Share created"
		case "share.revoked":
			return "Share revoked"
		default:
			return "Project access"
		}
	case "settings":
		switch eventKind {
		case "project.created":
			return "Project created"
		case "project.renamed":
			return "Project renamed"
		case "project.archived":
			return "Project archived"
		case "project.restored":
			return "Project restored"
		case "project.stages.updated":
			return "Workflow updated"
		default:
			return "Project settings"
		}
	default:
		switch eventKind {
		case "item.created":
			return "Task created"
		case "item.updated":
			return "Task updated"
		case "item.moved":
			return "Task reordered"
		case "item.deleted":
			return "Task deleted"
		default:
			return fallbackString(strings.ReplaceAll(eventKind, ".", " "), "Task activity")
		}
	}
}

func BuildDigestBody(recipient User, company Company, report CompanyReport) string {
	lines := []string{
		EmailGreeting(recipient),
		"",
		fmt.Sprintf("Here is your KompleteFlow digest for %s.", company.Name),
		"",
		fmt.Sprintf("Company: %s", company.Name),
		fmt.Sprintf("Projects tracked: %d", len(report.ProjectReports)),
	}

	itemCount := 0
	overdueCount := 0
	totalCompletion := 0
	for _, projectReport := range report.ProjectReports {
		itemCount += projectReport.ItemCount
		overdueCount += projectReport.OverdueCount
		totalCompletion += projectReport.CompletionPct
	}

	completionPct := 0
	if len(report.ProjectReports) > 0 {
		completionPct = totalCompletion / len(report.ProjectReports)
	}

	lines = append(lines,
		fmt.Sprintf("Items tracked: %d", itemCount),
		fmt.Sprintf("Portfolio completion: %d%%", completionPct),
		fmt.Sprintf("Overdue items: %d", overdueCount),
		"",
	)

	if len(report.ProjectReports) == 0 {
		lines = append(lines, "Project summary:", "- No tracked projects yet.")
		return strings.Join(lines, "\n")
	}

	lines = append(lines, "Project summary:")
	for _, projectReport := range report.ProjectReports {
		lines = append(lines, fmt.Sprintf(
			"- %s: %d items, %d%% complete, %d overdue",
			projectReport.ProjectName,
			projectReport.ItemCount,
			projectReport.CompletionPct,
			projectReport.OverdueCount,
		))
	}
	return strings.Join(lines, "\n")
}

func EmailGreeting(user User) string {
	label := EmailRecipientLabel(user)
	if label == "" {
		return "Hi,"
	}
	return "Hi " + label + ","
}

func EmailRecipientLabel(user User) string {
	displayName := ""
	if user.DisplayName != nil {
		displayName = strings.TrimSpace(*user.DisplayName)
	}
	if displayName != "" {
		return displayName
	}

	username := strings.TrimSpace(user.Username)
	if username == "" {
		return ""
	}

	emailPrefix := EmailLocalPart(user.Email)
	if emailPrefix != "" && strings.EqualFold(username, emailPrefix) {
		return ""
	}
	return username
}

func EmailPersonLabel(user User, fallback string) string {
	username := strings.TrimSpace(user.Username)
	displayName := ""
	if user.DisplayName != nil {
		displayName = strings.TrimSpace(*user.DisplayName)
	}

	switch {
	case displayName != "" && username != "" && !strings.EqualFold(displayName, username):
		return fmt.Sprintf("%s(%s)", displayName, username)
	case displayName != "":
		return displayName
	case username != "":
		return username
	default:
		return fallback
	}
}

func ProjectRoleLabel(role ProjectRole) string {
	switch role {
	case ProjectRoleOwner:
		return "Owner"
	case ProjectRoleManager:
		return "Manager"
	case ProjectRoleMember:
		return "Member"
	default:
		return strings.ReplaceAll(string(role), "_", " ")
	}
}

func EmailLocalPart(email string) string {
	trimmed := strings.TrimSpace(strings.ToLower(email))
	if at := strings.Index(trimmed, "@"); at > 0 {
		return trimmed[:at]
	}
	return trimmed
}

func fallbackString(value, fallback string) string {
	if strings.TrimSpace(value) == "" {
		return fallback
	}
	return value
}
