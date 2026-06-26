package domain

import (
	"fmt"
	"strings"
	"time"
)

type Project struct {
	ID          string       `json:"id"`
	CompanyID   string       `json:"company_id"`
	Name        string       `json:"name"`
	KeyPrefix   string       `json:"key_prefix"`
	Description string       `json:"description"`
	ViewerRole  *ProjectRole `json:"viewer_role,omitempty"`
	ArchivedAt  *time.Time   `json:"archived_at,omitempty"`
	CreatedAt   time.Time    `json:"created_at"`
	UpdatedAt   time.Time    `json:"updated_at"`
}

type ProjectMembership struct {
	ProjectID     string                    `json:"project_id"`
	UserID        string                    `json:"user_id"`
	Role          ProjectRole               `json:"role"`
	CompanyRole   *CompanyRole              `json:"company_role,omitempty"`
	Username      *string                   `json:"username,omitempty"`
	DisplayName   *string                   `json:"display_name,omitempty"`
	Email         *string                   `json:"email,omitempty"`
	AvatarURL     *string                   `json:"avatar_url,omitempty"`
	CanUpdateRole bool                      `json:"can_update_role"`
	CanRemove     bool                      `json:"can_remove"`
	GuardReason   *ProjectMemberGuardReason `json:"guard_reason,omitempty"`
	CreatedAt     time.Time                 `json:"created_at"`
	UpdatedAt     time.Time                 `json:"updated_at"`
	InvitedBy     string                    `json:"invited_by"`
	InvitedVia    string                    `json:"invited_via"`
}

type PendingProjectInvitation struct {
	ID                       string      `json:"id"`
	CompanyID                string      `json:"company_id"`
	ProjectID                string      `json:"project_id"`
	Email                    string      `json:"email"`
	Role                     ProjectRole `json:"role"`
	InvitedBy                string      `json:"invited_by"`
	OrganizationInvitationID *string     `json:"organization_invitation_id,omitempty"`
	Status                   string      `json:"status"`
	CreatedAt                time.Time   `json:"created_at"`
	UpdatedAt                time.Time   `json:"updated_at"`
	AcceptedAt               *time.Time  `json:"accepted_at,omitempty"`
	AcceptedUserID           *string     `json:"accepted_user_id,omitempty"`
}

type StageCategory string

const (
	StageCategoryBacklog    StageCategory = "backlog"
	StageCategoryTodo       StageCategory = "todo"
	StageCategoryInProgress StageCategory = "in_progress"
	StageCategoryDone       StageCategory = "done"
)

func (category StageCategory) Valid() bool {
	switch category {
	case StageCategoryBacklog, StageCategoryTodo, StageCategoryInProgress, StageCategoryDone:
		return true
	default:
		return false
	}
}

type Stage struct {
	ID        string        `json:"id"`
	ProjectID string        `json:"project_id"`
	Name      string        `json:"name"`
	Order     int           `json:"order"`
	Category  StageCategory `json:"category"`
	WIPLimit  *int          `json:"wip_limit,omitempty"`
	CreatedAt time.Time     `json:"created_at"`
	UpdatedAt time.Time     `json:"updated_at"`
}

type stageTemplate struct {
	Name     string
	Category StageCategory
}

var defaultStageTemplates = []stageTemplate{
	{Name: "Backlog", Category: StageCategoryBacklog},
	{Name: "Todo", Category: StageCategoryTodo},
	{Name: "In Progress", Category: StageCategoryInProgress},
	{Name: "Done", Category: StageCategoryDone},
}

func DefaultStages(projectID string, now time.Time) []Stage {
	stages := make([]Stage, 0, len(defaultStageTemplates))
	for index, template := range defaultStageTemplates {
		stages = append(stages, Stage{
			ID:        fmt.Sprintf("stg_%s_%02d", projectID, index+1),
			ProjectID: projectID,
			Name:      template.Name,
			Order:     index,
			Category:  template.Category,
			CreatedAt: now,
			UpdatedAt: now,
		})
	}
	return stages
}

func NormalizeKeyPrefix(input string) string {
	return strings.ToUpper(strings.TrimSpace(input))
}

func NewWorkItemKey(prefix string, seq int) string {
	return fmt.Sprintf("%s-%d", NormalizeKeyPrefix(prefix), seq)
}

func ProgressForStage(stages []Stage, stageID string) int {
	if len(stages) == 0 {
		return 0
	}
	for index, stage := range stages {
		if stage.ID != stageID {
			continue
		}
		switch stage.Category {
		case StageCategoryBacklog, StageCategoryTodo:
			return 0
		case StageCategoryDone:
			return 100
		}
		if len(stages) == 1 {
			return 0
		}
		return int(float64(index) / float64(len(stages)-1) * 100)
	}
	return 0
}

type ProjectSnapshot struct {
	Project        Project             `json:"project"`
	Members        []ProjectMembership `json:"members"`
	Stages         []Stage             `json:"stages"`
	Items          []WorkItem          `json:"items"`
	Attachments    []AttachmentView    `json:"attachments"`
	Comments       []Comment           `json:"comments"`
	ActivityEvents []ActivityEvent     `json:"activity_events"`
}
