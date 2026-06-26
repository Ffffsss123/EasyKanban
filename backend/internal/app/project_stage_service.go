package app

import (
	"slices"
	"strings"

	"kompleteflow/backend/internal/domain"
)

func (s *Service) UpdateStages(actorID, projectID string, input UpdateStagesInput) ([]domain.Stage, error) {
	access, err := s.requireProjectAccessContext(actorID, projectID)
	if err != nil {
		return nil, err
	}
	if !access.CanAdministerProject() {
		return nil, ErrForbidden
	}

	var (
		stages        []domain.Stage
		validationErr error
	)
	if err := s.withWriteStore(func(s *Service) {
		if len(input.Stages) == 0 {
			validationErr = ErrBadRequest
			return
		}

		now := s.store.Now()
		stages = make([]domain.Stage, 0, len(input.Stages))
		stageIDs := make(map[string]struct{}, len(input.Stages))
		for _, raw := range input.Stages {
			name := strings.TrimSpace(raw.Name)
			if name == "" || !raw.Category.Valid() {
				stages = nil
				validationErr = ErrBadRequest
				return
			}
			if raw.WIPLimit != nil && *raw.WIPLimit <= 0 {
				stages = nil
				validationErr = ErrBadRequest
				return
			}
			stageID := raw.ID
			if stageID == "" {
				stageID = s.store.NewID("stg")
			}
			if _, exists := stageIDs[stageID]; exists {
				stages = nil
				validationErr = ErrBadRequest
				return
			}
			stageIDs[stageID] = struct{}{}
			stages = append(stages, domain.Stage{
				ID:        stageID,
				ProjectID: projectID,
				Name:      name,
				Order:     raw.Order,
				Category:  raw.Category,
				WIPLimit:  raw.WIPLimit,
				CreatedAt: now,
				UpdatedAt: now,
			})
		}
		slices.SortFunc(stages, func(a, b domain.Stage) int { return a.Order - b.Order })
		for index := range stages {
			stages[index].Order = index
		}

		items := s.store.Items(projectID)
		for _, item := range items {
			if _, ok := stageIDs[item.StageID]; !ok {
				stages = nil
				validationErr = ErrConflict
				return
			}
		}

		s.store.SetStages(projectID, stages)
		for _, item := range items {
			item.Progress = domain.ProgressForStage(stages, item.StageID)
			item.UpdatedAt = now
			s.store.PutItem(item)
		}
		s.addActivityLocked(projectID, "", actorID, "project.stages.updated", map[string]any{
			"stage_count": len(stages),
		})
	}); err != nil {
		return nil, err
	}
	if validationErr != nil {
		return nil, validationErr
	}
	s.publishProjectEvent(projectID, "project.stages.updated", map[string]any{
		"stage_count": len(stages),
	})
	s.sendManagedProjectNotification(projectID, "", nil, actorID, "settings", "project.stages.updated", "", newNotificationDeliveryExclusions())
	return stages, nil
}

func (s *Service) Stages(actorID, projectID string) ([]domain.Stage, error) {
	if _, _, err := s.requireProjectAccess(actorID, projectID); err != nil {
		return nil, err
	}
	var stages []domain.Stage
	if err := s.withReadStore(func(s *Service) {
		stages = s.store.Stages(projectID)
	}); err != nil {
		return nil, err
	}
	return stages, nil
}
