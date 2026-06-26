package app

import (
	"slices"
	"strings"
	"time"

	"kompleteflow/backend/internal/domain"
)

func (s *Service) progressForStage(projectID, stageID string) int {
	stages := s.store.Stages(projectID)
	slices.SortFunc(stages, func(a, b domain.Stage) int { return a.Order - b.Order })
	return domain.ProgressForStage(stages, stageID)
}

func fallbackString(value, fallback string) string {
	if strings.TrimSpace(value) == "" {
		return fallback
	}
	return value
}

func optionalStringPointer(value string) *string {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func optionalStringValue(value *string) string {
	if value == nil {
		return ""
	}
	return strings.TrimSpace(*value)
}

func normalizeOptionalID(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func normalizeOptionalDisplayName(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func cloneOptionalInt(value *int) *int {
	if value == nil {
		return nil
	}
	clone := *value
	return &clone
}

func cloneOptionalString(value *string) *string {
	if value == nil {
		return nil
	}
	clone := *value
	return &clone
}

func cloneOptionalTime(value *time.Time) *time.Time {
	if value == nil {
		return nil
	}
	clone := *value
	return &clone
}

func (s *Service) validAssigneeLocked(projectID string, assigneeUserID *string) bool {
	if assigneeUserID == nil {
		return true
	}
	_, ok := s.store.ProjectMembership(projectID, *assigneeUserID)
	return ok
}

func nonZeroSize(value, fallback int64) int64 {
	if value > 0 {
		return value
	}
	return fallback
}
