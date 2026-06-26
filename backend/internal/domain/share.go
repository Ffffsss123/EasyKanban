package domain

import (
	"strings"
	"time"
)

type ShareTargetType string

const (
	ShareTargetProject ShareTargetType = "project"
)

type ShareGrant struct {
	ID                 string          `json:"id"`
	Token              string          `json:"token"`
	TargetType         ShareTargetType `json:"target_type"`
	TargetID           string          `json:"target_id"`
	ProjectID          string          `json:"project_id"`
	IncludeDescription bool            `json:"include_description"`
	ExpiresAt          *time.Time      `json:"expires_at,omitempty"`
	CreatedBy          string          `json:"created_by"`
	CreatedAt          time.Time       `json:"created_at"`
}

type ProjectShareListItem struct {
	ID                 string     `json:"id"`
	Token              string     `json:"token"`
	ProjectID          string     `json:"project_id"`
	ProjectName        string     `json:"project_name"`
	IncludeDescription bool       `json:"include_description"`
	ExpiresAt          *time.Time `json:"expires_at,omitempty"`
	CreatedAt          time.Time  `json:"created_at"`
}

type ProjectShareView struct {
	ProjectID          string               `json:"project_id"`
	ProjectName        string               `json:"project_name"`
	ProjectDescription string               `json:"project_description"`
	KeyPrefix          string               `json:"key_prefix"`
	Stages             []SharedProjectStage `json:"stages"`
	Items              []SharedTaskSummary  `json:"items"`
	CompletionPct      int                  `json:"completion_pct"`
	ItemCount          int                  `json:"item_count"`
	UpdatedAt          time.Time            `json:"updated_at"`
}

type SharedProjectStage struct {
	ID       string        `json:"id"`
	Name     string        `json:"name"`
	Order    int           `json:"order"`
	Category StageCategory `json:"category"`
	WIPLimit *int          `json:"wip_limit,omitempty"`
}

type SharedTaskSummary struct {
	ItemID            string           `json:"item_id"`
	ItemKey           string           `json:"item_key"`
	Title             string           `json:"title"`
	DescriptionJSON   *string          `json:"description_json,omitempty"`
	DescriptionText   *string          `json:"description_text,omitempty"`
	Attachments       []AttachmentView `json:"attachments"`
	Comments          []SharedComment  `json:"comments"`
	StageID           string           `json:"stage_id"`
	StageName         string           `json:"stage_name"`
	AssigneeName      *string          `json:"assignee_name,omitempty"`
	AssigneeAvatarURL *string          `json:"assignee_avatar_url,omitempty"`
	Priority          string           `json:"priority"`
	Labels            []string         `json:"labels"`
	EstimatePoints    *int             `json:"estimate_points,omitempty"`
	Blocked           bool             `json:"blocked"`
	BlockedReason     string           `json:"blocked_reason"`
	StartTime         *time.Time       `json:"start_time,omitempty"`
	EndTime           *time.Time       `json:"end_time,omitempty"`
	Progress          int              `json:"progress"`
	SortOrder         int              `json:"sort_order"`
	UpdatedAt         time.Time        `json:"updated_at"`
}

type SharedComment struct {
	ID              string    `json:"id"`
	AuthorName      *string   `json:"author_name,omitempty"`
	AuthorAvatarURL *string   `json:"author_avatar_url,omitempty"`
	Body            string    `json:"body"`
	CreatedAt       time.Time `json:"created_at"`
}

func NormalizeShareExpiry(now time.Time, raw string) (*time.Time, bool) {
	switch strings.TrimSpace(strings.ToLower(raw)) {
	case "", "7d":
		expiresAt := now.Add(7 * 24 * time.Hour)
		return &expiresAt, true
	case "24h":
		expiresAt := now.Add(24 * time.Hour)
		return &expiresAt, true
	case "30d":
		expiresAt := now.Add(30 * 24 * time.Hour)
		return &expiresAt, true
	case "never":
		return nil, true
	default:
		return nil, false
	}
}

func ShareExpiryLabel(expiresAt *time.Time) string {
	if expiresAt == nil {
		return "never"
	}
	return expiresAt.UTC().Format(time.RFC3339)
}

func ShareExpired(grant ShareGrant, now time.Time) bool {
	return grant.ExpiresAt != nil && !grant.ExpiresAt.After(now)
}

func SharedTaskAssigneeIDs(items []WorkItem) []string {
	ids := make([]string, 0, len(items))
	for _, item := range items {
		if item.AssigneeUserID != nil && strings.TrimSpace(*item.AssigneeUserID) != "" {
			ids = append(ids, *item.AssigneeUserID)
		}
	}
	return ids
}

func SharedCommentAuthorIDs(comments []Comment) []string {
	ids := make([]string, 0, len(comments))
	for _, comment := range comments {
		if strings.TrimSpace(comment.AuthorID) != "" {
			ids = append(ids, comment.AuthorID)
		}
	}
	return ids
}

func BuildSharedComments(
	comments []Comment,
	usersByID map[string]User,
) []SharedComment {
	sharedComments := make([]SharedComment, 0, len(comments))
	for _, comment := range comments {
		var authorName *string
		var authorAvatarURL *string
		if user, ok := usersByID[comment.AuthorID]; ok {
			authorName = sharedUserName(user)
			authorAvatarURL = sharedUserAvatarURL(user)
		}
		sharedComments = append(sharedComments, SharedComment{
			ID:              comment.ID,
			AuthorName:      authorName,
			AuthorAvatarURL: authorAvatarURL,
			Body:            comment.Body,
			CreatedAt:       comment.CreatedAt,
		})
	}
	return sharedComments
}

func BuildSharedTaskSummary(
	item WorkItem,
	stages []Stage,
	usersByID map[string]User,
	includeDescription bool,
	attachments []AttachmentView,
	comments []SharedComment,
) SharedTaskSummary {
	item.Progress = ProgressForStage(stages, item.StageID)
	stageName := ""
	for _, stage := range stages {
		if stage.ID == item.StageID {
			stageName = stage.Name
			break
		}
	}

	var assignee *string
	var assigneeAvatarURL *string
	if item.AssigneeUserID != nil {
		if user, ok := usersByID[*item.AssigneeUserID]; ok {
			assignee = sharedUserName(user)
			assigneeAvatarURL = sharedUserAvatarURL(user)
		}
	} else if item.AssigneeDisplayName != nil {
		displayName := strings.TrimSpace(*item.AssigneeDisplayName)
		if displayName != "" {
			assignee = &displayName
		}
	}

	var descriptionText *string
	var descriptionJSON *string
	if includeDescription {
		descriptionJSONValue := strings.TrimSpace(item.DescriptionJSON)
		if descriptionJSONValue != "" {
			descriptionJSON = &descriptionJSONValue
		}
		description := strings.TrimSpace(item.DescriptionText)
		if description != "" {
			descriptionText = &description
		}
	}

	return SharedTaskSummary{
		ItemID:            item.ID,
		ItemKey:           item.Key,
		Title:             item.Title,
		DescriptionJSON:   descriptionJSON,
		DescriptionText:   descriptionText,
		Attachments:       append([]AttachmentView{}, attachments...),
		Comments:          append([]SharedComment{}, comments...),
		StageID:           item.StageID,
		StageName:         stageName,
		AssigneeName:      assignee,
		AssigneeAvatarURL: assigneeAvatarURL,
		Priority:          item.Priority,
		Labels:            append([]string{}, item.Labels...),
		EstimatePoints:    cloneOptionalInt(item.EstimatePoints),
		Blocked:           item.Blocked,
		BlockedReason:     item.BlockedReason,
		StartTime:         item.StartTime,
		EndTime:           item.EndTime,
		Progress:          item.Progress,
		SortOrder:         item.SortOrder,
		UpdatedAt:         item.UpdatedAt,
	}
}

func sharedUserName(user User) *string {
	if user.DisplayName != nil {
		displayName := strings.TrimSpace(*user.DisplayName)
		if displayName != "" {
			return &displayName
		}
	}
	username := strings.TrimSpace(user.Username)
	if username == "" {
		return nil
	}
	return &username
}

func sharedUserAvatarURL(user User) *string {
	if user.AvatarURL == nil {
		return nil
	}
	avatarURL := strings.TrimSpace(*user.AvatarURL)
	if avatarURL == "" {
		return nil
	}
	return &avatarURL
}

func cloneOptionalInt(value *int) *int {
	if value == nil {
		return nil
	}
	clone := *value
	return &clone
}
