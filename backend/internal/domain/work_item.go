package domain

import (
	"slices"
	"strings"
	"time"
)

type WorkItem struct {
	ID                  string     `json:"id"`
	ProjectID           string     `json:"project_id"`
	Key                 string     `json:"key"`
	Title               string     `json:"title"`
	DescriptionJSON     string     `json:"description_json"`
	DescriptionText     string     `json:"description_text"`
	CreatorUserID       string     `json:"creator_user_id"`
	AssigneeUserID      *string    `json:"assignee_user_id,omitempty"`
	AssigneeDisplayName *string    `json:"assignee_display_name,omitempty"`
	StageID             string     `json:"stage_id"`
	StartTime           *time.Time `json:"start_time,omitempty"`
	EndTime             *time.Time `json:"end_time,omitempty"`
	Priority            string     `json:"priority"`
	Labels              []string   `json:"labels"`
	EstimatePoints      *int       `json:"estimate_points,omitempty"`
	Blocked             bool       `json:"blocked"`
	BlockedReason       string     `json:"blocked_reason"`
	Progress            int        `json:"progress"`
	SortOrder           int        `json:"sort_order"`
	ArchivedAt          *time.Time `json:"archived_at,omitempty"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}

type Attachment struct {
	ID            string    `json:"id"`
	ProjectID     string    `json:"project_id"`
	WorkItemID    string    `json:"work_item_id"`
	FileName      string    `json:"file_name"`
	ContentType   string    `json:"content_type"`
	SizeBytes     int64     `json:"size_bytes"`
	Source        string    `json:"source"`
	StorageBucket string    `json:"-"`
	StoragePath   string    `json:"-"`
	PublicURL     string    `json:"-"`
	UploadedBy    string    `json:"uploaded_by"`
	CreatedAt     time.Time `json:"created_at"`
}

type AttachmentView struct {
	ID          string    `json:"id"`
	ProjectID   string    `json:"project_id"`
	WorkItemID  string    `json:"work_item_id"`
	FileName    string    `json:"file_name"`
	ContentType string    `json:"content_type"`
	SizeBytes   int64     `json:"size_bytes"`
	Source      string    `json:"source"`
	UploadedBy  string    `json:"uploaded_by"`
	CreatedAt   time.Time `json:"created_at"`
	DownloadURL *string   `json:"download_url,omitempty"`
}

type Comment struct {
	ID         string    `json:"id"`
	ProjectID  string    `json:"project_id"`
	WorkItemID string    `json:"work_item_id"`
	AuthorID   string    `json:"author_id"`
	Body       string    `json:"body"`
	CreatedAt  time.Time `json:"created_at"`
}

type ActivityEvent struct {
	ID         string         `json:"id"`
	Scope      string         `json:"scope,omitempty"`
	CompanyID  string         `json:"company_id,omitempty"`
	ProjectID  string         `json:"project_id"`
	WorkItemID *string        `json:"work_item_id,omitempty"`
	ActorID    string         `json:"actor_id"`
	Kind       string         `json:"kind"`
	Payload    map[string]any `json:"payload"`
	CreatedAt  time.Time      `json:"created_at"`
}

func NormalizePriority(value string) (string, bool) {
	normalized := strings.ToLower(strings.TrimSpace(value))
	if normalized == "" {
		normalized = "medium"
	}
	switch normalized {
	case "low", "medium", "high", "urgent":
		return normalized, true
	default:
		return "", false
	}
}

const (
	AttachmentSourceDirect      = "direct"
	AttachmentSourceDescription = "description"
)

func NormalizeAttachmentSource(value string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "", AttachmentSourceDirect:
		return AttachmentSourceDirect, true
	case AttachmentSourceDescription:
		return AttachmentSourceDescription, true
	default:
		return "", false
	}
}

func AttachmentIsDirect(attachment Attachment) bool {
	source, ok := NormalizeAttachmentSource(attachment.Source)
	return !ok || source == AttachmentSourceDirect
}

func AttachmentIsDescription(attachment Attachment) bool {
	source, ok := NormalizeAttachmentSource(attachment.Source)
	return ok && source == AttachmentSourceDescription
}

func SanitizeLabels(labels []string) []string {
	if len(labels) == 0 {
		return []string{}
	}

	seen := map[string]struct{}{}
	result := make([]string, 0, len(labels))
	for _, label := range labels {
		trimmed := strings.TrimSpace(label)
		if trimmed == "" {
			continue
		}
		if _, ok := seen[trimmed]; ok {
			continue
		}
		seen[trimmed] = struct{}{}
		result = append(result, trimmed)
	}
	return result
}

func NormalizeBlockedReason(blocked bool, reason string) string {
	if !blocked {
		return ""
	}
	return strings.TrimSpace(reason)
}

func NormalizeEstimatePoints(value *int) (*int, bool) {
	if value == nil {
		return nil, true
	}
	if *value <= 0 {
		return nil, false
	}
	normalized := *value
	return &normalized, true
}

func InvalidTimeRange(startTime, endTime *time.Time) bool {
	if startTime == nil || endTime == nil {
		return false
	}
	return endTime.Before(*startTime)
}

func NormalizeWorkItemProgress(stages []Stage, items []WorkItem) []WorkItem {
	if len(items) == 0 {
		return items
	}

	normalized := make([]WorkItem, len(items))
	for index, item := range items {
		item.Progress = ProgressForStage(stages, item.StageID)
		normalized[index] = item
	}
	return normalized
}

func ActiveWorkItems(items []WorkItem) []WorkItem {
	active := make([]WorkItem, 0, len(items))
	for _, item := range items {
		if item.ArchivedAt == nil {
			active = append(active, item)
		}
	}
	return active
}

func AttachmentStoragePath(companyID, projectID, itemID, attachmentID, fileName string) string {
	return strings.Join([]string{
		"companies",
		companyID,
		"projects",
		projectID,
		"items",
		itemID,
		attachmentID + "-" + SanitizeFileName(fileName),
	}, "/")
}

func AvatarStoragePath(userID, avatarID, fileName string) string {
	return strings.Join([]string{
		"users",
		userID,
		"avatars",
		avatarID + "-" + SanitizeFileName(fileName),
	}, "/")
}

func SanitizeFileName(fileName string) string {
	trimmed := strings.TrimSpace(fileName)
	if trimmed == "" {
		return "attachment"
	}
	sanitized := strings.Map(func(r rune) rune {
		switch {
		case r >= 'a' && r <= 'z':
			return r
		case r >= 'A' && r <= 'Z':
			return r
		case r >= '0' && r <= '9':
			return r
		case r == '.', r == '-', r == '_':
			return r
		default:
			return '-'
		}
	}, trimmed)
	sanitized = strings.Trim(sanitized, "-.")
	if sanitized == "" {
		return "attachment"
	}
	return sanitized
}

func AttachmentsForWorkItem(attachments []Attachment, itemID string) []Attachment {
	result := make([]Attachment, 0)
	for _, attachment := range attachments {
		if attachment.WorkItemID == itemID {
			result = append(result, attachment)
		}
	}
	return result
}

func DirectAttachmentsForWorkItem(attachments []Attachment, itemID string) []Attachment {
	result := make([]Attachment, 0)
	for _, attachment := range attachments {
		if attachment.WorkItemID == itemID && AttachmentIsDirect(attachment) {
			result = append(result, attachment)
		}
	}
	return result
}

func UnreferencedDescriptionAttachmentsForWorkItem(attachments []Attachment, item WorkItem) []Attachment {
	result := make([]Attachment, 0)
	for _, attachment := range attachments {
		if attachment.WorkItemID != item.ID || !AttachmentIsDescription(attachment) {
			continue
		}
		if !WorkItemDescriptionReferencesAttachment(item, attachment) {
			result = append(result, attachment)
		}
	}
	return result
}

func AttachmentForWorkItem(attachments []Attachment, itemID, attachmentID string) (Attachment, bool) {
	for _, attachment := range attachments {
		if attachment.WorkItemID == itemID && attachment.ID == attachmentID {
			return attachment, true
		}
	}
	return Attachment{}, false
}

func WorkItemDescriptionReferencesAttachment(item WorkItem, attachment Attachment) bool {
	publicURL := strings.TrimSpace(attachment.PublicURL)
	if publicURL == "" {
		return false
	}
	return strings.Contains(item.DescriptionJSON, publicURL) ||
		strings.Contains(item.DescriptionText, publicURL)
}

func DuplicateWorkItemTitle(title string) string {
	trimmed := strings.TrimSpace(title)
	if trimmed == "" {
		return "Copy"
	}
	return "Copy of " + trimmed
}

func NextWorkItemSortOrder(items []WorkItem, stageID string) int {
	maxOrder := 0
	for _, item := range items {
		if item.StageID == stageID && item.SortOrder > maxOrder {
			maxOrder = item.SortOrder
		}
	}
	return maxOrder + 1024
}

func ReorderWorkItemsForMove(
	items []WorkItem,
	existing WorkItem,
	targetStageID string,
	beforeItemID *string,
	progress int,
	now time.Time,
) ([]WorkItem, WorkItem, bool) {
	beforeID := ""
	if beforeItemID != nil {
		beforeID = strings.TrimSpace(*beforeItemID)
	}
	if beforeID == existing.ID {
		beforeID = ""
	}

	targetItems := make([]WorkItem, 0)
	for _, item := range items {
		if item.ID == existing.ID || item.StageID != targetStageID {
			continue
		}
		targetItems = append(targetItems, item)
	}
	slices.SortFunc(targetItems, CompareWorkItemManualOrder)

	moved := existing
	moved.StageID = targetStageID
	moved.Progress = progress
	moved.UpdatedAt = now

	nextItems := make([]WorkItem, 0, len(targetItems)+1)
	inserted := false
	for _, item := range targetItems {
		if beforeID != "" && item.ID == beforeID {
			nextItems = append(nextItems, moved)
			inserted = true
		}
		nextItems = append(nextItems, item)
	}
	if beforeID != "" && !inserted {
		return nil, WorkItem{}, false
	}
	if !inserted {
		nextItems = append(nextItems, moved)
	}

	for index := range nextItems {
		nextItems[index].SortOrder = (index + 1) * 1024
		if nextItems[index].ID == moved.ID {
			moved = nextItems[index]
		}
	}
	return nextItems, moved, true
}

func CompareWorkItemManualOrder(left, right WorkItem) int {
	if left.SortOrder != right.SortOrder {
		return left.SortOrder - right.SortOrder
	}
	if !left.CreatedAt.Equal(right.CreatedAt) {
		if left.CreatedAt.Before(right.CreatedAt) {
			return -1
		}
		return 1
	}
	return strings.Compare(left.ID, right.ID)
}
