package domain

import "time"

type StageCount struct {
	StageID   string `json:"stage_id"`
	StageName string `json:"stage_name"`
	Count     int    `json:"count"`
}

type ProjectReport struct {
	ProjectID     string       `json:"project_id"`
	ProjectName   string       `json:"project_name"`
	ItemCount     int          `json:"item_count"`
	CompletionPct int          `json:"completion_pct"`
	OverdueCount  int          `json:"overdue_count"`
	StageCounts   []StageCount `json:"stage_counts"`
}

type CompanyReport struct {
	CompanyID      string          `json:"company_id"`
	ProjectReports []ProjectReport `json:"project_reports"`
	GeneratedAt    time.Time       `json:"generated_at"`
}

type CompanyAudit struct {
	CompanyID   string           `json:"company_id"`
	GeneratedAt time.Time        `json:"generated_at"`
	Events      []AuditEventView `json:"events"`
}

type AuditEventView struct {
	ID               string         `json:"id"`
	Scope            string         `json:"scope"`
	ProjectID        *string        `json:"project_id,omitempty"`
	ProjectName      *string        `json:"project_name,omitempty"`
	WorkItemID       *string        `json:"work_item_id,omitempty"`
	ActorID          string         `json:"actor_id"`
	ActorUsername    *string        `json:"actor_username,omitempty"`
	ActorDisplayName *string        `json:"actor_display_name,omitempty"`
	ActorEmail       *string        `json:"actor_email,omitempty"`
	ActorAvatarURL   *string        `json:"actor_avatar_url,omitempty"`
	Kind             string         `json:"kind"`
	Payload          map[string]any `json:"payload"`
	CreatedAt        time.Time      `json:"created_at"`
}

type OperationRun struct {
	ID               string    `json:"id"`
	CompanyID        string    `json:"company_id"`
	Scope            string    `json:"scope"`
	Kind             string    `json:"kind"`
	Status           string    `json:"status"`
	ProjectID        *string   `json:"project_id,omitempty"`
	ProjectName      *string   `json:"project_name,omitempty"`
	ActorID          string    `json:"actor_id"`
	ActorUsername    *string   `json:"actor_username,omitempty"`
	ActorDisplayName *string   `json:"actor_display_name,omitempty"`
	ActorEmail       *string   `json:"actor_email,omitempty"`
	ActorAvatarURL   *string   `json:"actor_avatar_url,omitempty"`
	RecipientEmail   *string   `json:"recipient_email,omitempty"`
	Format           *string   `json:"format,omitempty"`
	FileName         *string   `json:"file_name,omitempty"`
	Subject          *string   `json:"subject,omitempty"`
	ProjectCount     *int      `json:"project_count,omitempty"`
	ItemCount        *int      `json:"item_count,omitempty"`
	OverdueCount     *int      `json:"overdue_count,omitempty"`
	CompletionPct    *int      `json:"completion_pct,omitempty"`
	ErrorMessage     *string   `json:"error_message,omitempty"`
	CreatedAt        time.Time `json:"created_at"`
}

type CompanyOperations struct {
	CompanyID   string         `json:"company_id"`
	GeneratedAt time.Time      `json:"generated_at"`
	Runs        []OperationRun `json:"runs"`
}

type DigestDelivery struct {
	ID             string    `json:"id"`
	CompanyID      string    `json:"company_id"`
	RecipientEmail string    `json:"recipient_email"`
	Subject        string    `json:"subject"`
	Status         string    `json:"status"`
	ProjectCount   int       `json:"project_count"`
	ItemCount      int       `json:"item_count"`
	OverdueCount   int       `json:"overdue_count"`
	CompletionPct  int       `json:"completion_pct"`
	GeneratedAt    time.Time `json:"generated_at"`
}

func CompletionPercentage(stages []Stage, items []WorkItem) int {
	if len(items) == 0 {
		return 0
	}
	doneStageIDs := map[string]struct{}{}
	for _, stage := range stages {
		if stage.Category == StageCategoryDone {
			doneStageIDs[stage.ID] = struct{}{}
		}
	}
	done := 0
	for _, item := range items {
		if _, ok := doneStageIDs[item.StageID]; ok {
			done++
		}
	}
	return int(float64(done) / float64(len(items)) * 100)
}

func StageCounts(stages []Stage, items []WorkItem) []StageCount {
	counts := make([]StageCount, 0, len(stages))
	byStage := map[string]int{}
	for _, item := range items {
		byStage[item.StageID]++
	}
	for _, stage := range stages {
		counts = append(counts, StageCount{
			StageID:   stage.ID,
			StageName: stage.Name,
			Count:     byStage[stage.ID],
		})
	}
	return counts
}
