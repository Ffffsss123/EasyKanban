package app

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"kompleteflow/backend/internal/blob"
	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/richtext"
	"kompleteflow/backend/internal/ws"
)

const activityChangeTextMaxRunes = 80

type itemUpdateActivityChange struct {
	Field string `json:"field"`
	From  any    `json:"from"`
	To    any    `json:"to"`
}

func (s *Service) CreateItem(actorID, projectID string, input CreateItemInput) (domain.WorkItem, error) {
	project, _, err := s.requireProjectAccess(actorID, projectID)
	if err != nil {
		return domain.WorkItem{}, err
	}
	title := strings.TrimSpace(input.Title)
	if title == "" {
		return domain.WorkItem{}, ErrBadRequest
	}
	priority, ok := domain.NormalizePriority(input.Priority)
	if !ok {
		return domain.WorkItem{}, ErrBadRequest
	}
	if domain.InvalidTimeRange(input.StartTime, input.EndTime) {
		return domain.WorkItem{}, ErrBadRequest
	}
	estimatePoints, ok := domain.NormalizeEstimatePoints(input.EstimatePoints)
	if !ok {
		return domain.WorkItem{}, ErrBadRequest
	}
	descriptionJSON, descriptionText, ok := richtext.NormalizeDescription(input.DescriptionJSON, input.DescriptionText)
	if !ok {
		return domain.WorkItem{}, ErrBadRequest
	}
	assigneeUserID := normalizeOptionalID(input.AssigneeUserID)
	assigneeDisplayName := normalizeOptionalDisplayName(input.AssigneeDisplayName)
	if assigneeUserID != nil && assigneeDisplayName != nil {
		return domain.WorkItem{}, ErrBadRequest
	}

	var item domain.WorkItem
	if err := s.withWriteStore(func(s *Service) {
		if !s.validAssigneeLocked(projectID, assigneeUserID) {
			item = domain.WorkItem{}
			return
		}
		now := s.store.Now()
		stages := s.store.Stages(projectID)
		if len(stages) == 0 {
			return
		}
		defaultStageID := stages[0].ID
		item = domain.WorkItem{
			ID:                  s.store.NewID("itm"),
			ProjectID:           projectID,
			Key:                 s.store.NextWorkItemKey(project),
			Title:               title,
			DescriptionJSON:     descriptionJSON,
			DescriptionText:     descriptionText,
			CreatorUserID:       actorID,
			AssigneeUserID:      assigneeUserID,
			AssigneeDisplayName: assigneeDisplayName,
			StageID:             defaultStageID,
			StartTime:           input.StartTime,
			EndTime:             input.EndTime,
			Priority:            priority,
			Labels:              domain.SanitizeLabels(input.Labels),
			EstimatePoints:      estimatePoints,
			Blocked:             input.Blocked,
			BlockedReason:       domain.NormalizeBlockedReason(input.Blocked, input.BlockedReason),
			Progress:            0,
			SortOrder:           domain.NextWorkItemSortOrder(s.store.Items(projectID), defaultStageID),
			CreatedAt:           now,
			UpdatedAt:           now,
		}
		s.store.PutItem(item)
		itemID := item.ID
		s.addActivityLocked(projectID, itemID, actorID, "item.created", map[string]any{
			"item_id": item.ID,
			"key":     item.Key,
			"title":   item.Title,
		})
		s.publishEvent(ws.Event{Type: "item.created", ProjectID: projectID, Payload: item})
	}); err != nil {
		return domain.WorkItem{}, err
	}
	if item.ID == "" {
		return domain.WorkItem{}, ErrBadRequest
	}
	if item.AssigneeUserID != nil {
		s.sendAssignmentNotification(projectID, item.ID, actorID, *item.AssigneeUserID)
	} else {
		s.sendManagedProjectNotification(projectID, item.ID, &item, actorID, "task_update", "item.created", "", newNotificationDeliveryExclusions())
	}
	return item, nil
}

func (s *Service) UpdateItem(actorID, projectID, itemID string, input UpdateItemInput) (domain.WorkItem, error) {
	if _, _, err := s.requireProjectAccess(actorID, projectID); err != nil {
		return domain.WorkItem{}, err
	}

	var (
		item                          domain.WorkItem
		found                         bool
		cleanupDescriptionAttachments bool
		notifyAssigneeUserID          string
		notifyStageChange             bool
	)
	if err := s.withWriteStore(func(s *Service) {
		existing, ok := s.store.Item(projectID, itemID)
		if !ok {
			return
		}
		found = true
		before := existing
		previousAssigneeUserID := optionalStringValue(existing.AssigneeUserID)
		if input.Title.Set {
			if input.Title.Value == nil {
				item = domain.WorkItem{}
				return
			}
			existing.Title = strings.TrimSpace(*input.Title.Value)
			if existing.Title == "" {
				item = domain.WorkItem{}
				return
			}
		}
		if input.DescriptionJSON.Set {
			existing.DescriptionJSON = optionalStringValue(input.DescriptionJSON.Value)
		}
		if input.DescriptionText.Set {
			existing.DescriptionText = optionalStringValue(input.DescriptionText.Value)
		}
		normalizedDescriptionJSON, normalizedDescriptionText, ok := richtext.NormalizeDescription(
			existing.DescriptionJSON,
			existing.DescriptionText,
		)
		if !ok {
			item = domain.WorkItem{}
			return
		}
		existing.DescriptionJSON = normalizedDescriptionJSON
		existing.DescriptionText = normalizedDescriptionText
		cleanupDescriptionAttachments = input.DescriptionJSON.Set || input.DescriptionText.Set
		if input.AssigneeUserID.Set && input.AssigneeDisplayName.Set {
			nextAssigneeUserID := normalizeOptionalID(input.AssigneeUserID.Value)
			nextAssigneeDisplayName := normalizeOptionalDisplayName(input.AssigneeDisplayName.Value)
			if nextAssigneeUserID != nil && nextAssigneeDisplayName != nil {
				item = domain.WorkItem{}
				return
			}
		}
		if input.AssigneeUserID.Set {
			nextAssigneeUserID := normalizeOptionalID(input.AssigneeUserID.Value)
			if !s.validAssigneeLocked(projectID, nextAssigneeUserID) {
				item = domain.WorkItem{}
				return
			}
			existing.AssigneeUserID = nextAssigneeUserID
			if nextAssigneeUserID != nil {
				existing.AssigneeDisplayName = nil
			}
			if nextAssigneeUserID == nil && !input.AssigneeDisplayName.Set {
				existing.AssigneeDisplayName = nil
			}
		}
		if input.AssigneeDisplayName.Set {
			nextAssigneeDisplayName := normalizeOptionalDisplayName(input.AssigneeDisplayName.Value)
			existing.AssigneeDisplayName = nextAssigneeDisplayName
			if nextAssigneeDisplayName != nil {
				existing.AssigneeUserID = nil
			}
		}
		if existing.AssigneeUserID != nil && existing.AssigneeDisplayName != nil {
			item = domain.WorkItem{}
			return
		}
		if input.StartTime.Set {
			existing.StartTime = input.StartTime.Value
		}
		if input.EndTime.Set {
			existing.EndTime = input.EndTime.Value
		}
		if domain.InvalidTimeRange(existing.StartTime, existing.EndTime) {
			item = domain.WorkItem{}
			return
		}
		if input.Priority.Set {
			priority, ok := domain.NormalizePriority(optionalStringValue(input.Priority.Value))
			if !ok {
				item = domain.WorkItem{}
				return
			}
			existing.Priority = priority
		}
		if input.Labels.Set {
			existing.Labels = domain.SanitizeLabels(input.Labels.Value)
		}
		if input.EstimatePoints.Set {
			estimatePoints, ok := domain.NormalizeEstimatePoints(input.EstimatePoints.Value)
			if !ok {
				item = domain.WorkItem{}
				return
			}
			existing.EstimatePoints = estimatePoints
		}
		if input.Blocked.Set {
			existing.Blocked = input.Blocked.Value != nil && *input.Blocked.Value
		}
		if input.BlockedReason.Set {
			existing.BlockedReason = optionalStringValue(input.BlockedReason.Value)
		}
		existing.BlockedReason = domain.NormalizeBlockedReason(existing.Blocked, existing.BlockedReason)
		if input.StageID.Set {
			stageID := optionalStringValue(input.StageID.Value)
			if strings.TrimSpace(stageID) == "" {
				item = domain.WorkItem{}
				return
			}
			if _, ok := s.store.Stage(projectID, stageID); !ok {
				item = domain.WorkItem{}
				return
			}
			existing.StageID = stageID
			existing.Progress = s.progressForStage(projectID, existing.StageID)
		}
		now := s.store.Now()
		if input.Archived.Set {
			archive := input.Archived.Value != nil && *input.Archived.Value
			if archive && existing.ArchivedAt == nil {
				existing.ArchivedAt = &now
			}
			if !archive {
				existing.ArchivedAt = nil
			}
		}
		changes := itemUpdateActivityChanges(before, existing)
		if len(changes) == 0 {
			item = existing
			return
		}

		existing.UpdatedAt = now
		s.store.PutItem(existing)
		item = existing
		nextAssigneeUserID := optionalStringValue(item.AssigneeUserID)
		if input.AssigneeUserID.Set && nextAssigneeUserID != "" && nextAssigneeUserID != previousAssigneeUserID {
			notifyAssigneeUserID = nextAssigneeUserID
		}
		notifyStageChange = before.StageID != item.StageID
		workItemID := item.ID
		s.addActivityLocked(projectID, workItemID, actorID, "item.updated", map[string]any{
			"item_id": item.ID,
			"changes": changes,
		})
		s.publishEvent(ws.Event{Type: "item.updated", ProjectID: projectID, Payload: item})
	}); err != nil {
		return domain.WorkItem{}, err
	}
	if !found {
		return domain.WorkItem{}, ErrNotFound
	}
	if item.ID == "" {
		return domain.WorkItem{}, ErrBadRequest
	}
	if cleanupDescriptionAttachments {
		s.cleanupUnreferencedDescriptionAttachments(projectID, item.ID)
	}
	if notifyAssigneeUserID != "" {
		s.sendAssignmentNotification(projectID, item.ID, actorID, notifyAssigneeUserID)
	}
	if notifyStageChange {
		s.sendWorkItemNotification(projectID, item.ID, actorID, "stage_change", "")
	}
	if notifyAssigneeUserID == "" && !notifyStageChange {
		s.sendManagedProjectNotification(projectID, item.ID, &item, actorID, "task_update", "item.updated", "", newNotificationDeliveryExclusions())
	}
	return item, nil
}

func itemUpdateActivityChanges(before, after domain.WorkItem) []itemUpdateActivityChange {
	changes := make([]itemUpdateActivityChange, 0)
	appendChange := func(field string, from, to any) {
		changes = append(changes, itemUpdateActivityChange{
			Field: field,
			From:  from,
			To:    to,
		})
	}

	if before.Title != after.Title {
		appendChange("title", activityTextValue(before.Title), activityTextValue(after.Title))
	}
	if !richDescriptionActivityValuesEqual(before, after) {
		appendChange("description", nil, nil)
	}
	if before.StageID != after.StageID {
		appendChange("stage_id", before.StageID, after.StageID)
	}
	if !optionalStringPointersEqual(before.AssigneeUserID, after.AssigneeUserID) ||
		!optionalStringPointersEqual(before.AssigneeDisplayName, after.AssigneeDisplayName) {
		appendChange("assignee_user_id", activityAssigneeValue(before), activityAssigneeValue(after))
	}
	if !optionalTimePointersEqual(before.StartTime, after.StartTime) || !optionalTimePointersEqual(before.EndTime, after.EndTime) {
		appendChange("schedule", activityScheduleValue(before), activityScheduleValue(after))
	}
	if before.Priority != after.Priority {
		appendChange("priority", before.Priority, after.Priority)
	}
	if !slices.Equal(before.Labels, after.Labels) {
		appendChange("labels", append([]string{}, before.Labels...), append([]string{}, after.Labels...))
	}
	if !optionalIntPointersEqual(before.EstimatePoints, after.EstimatePoints) {
		appendChange("estimate_points", activityOptionalIntValue(before.EstimatePoints), activityOptionalIntValue(after.EstimatePoints))
	}
	if before.Blocked != after.Blocked {
		appendChange("blocked", before.Blocked, after.Blocked)
	}
	if before.BlockedReason != after.BlockedReason {
		appendChange("blocked_reason", activityTextValue(before.BlockedReason), activityTextValue(after.BlockedReason))
	}
	if workItemArchived(before) != workItemArchived(after) {
		appendChange("archived", workItemArchived(before), workItemArchived(after))
	}

	return changes
}

func richDescriptionActivityValuesEqual(before, after domain.WorkItem) bool {
	beforeJSON, beforeText, beforeOK := richtext.NormalizeDescription(before.DescriptionJSON, before.DescriptionText)
	afterJSON, afterText, afterOK := richtext.NormalizeDescription(after.DescriptionJSON, after.DescriptionText)
	if !beforeOK || !afterOK {
		return before.DescriptionJSON == after.DescriptionJSON && before.DescriptionText == after.DescriptionText
	}
	return beforeJSON == afterJSON && beforeText == afterText
}

func activityTextValue(value string) string {
	trimmed := strings.TrimSpace(value)
	runes := []rune(trimmed)
	if len(runes) <= activityChangeTextMaxRunes {
		return trimmed
	}
	return strings.TrimSpace(string(runes[:activityChangeTextMaxRunes])) + "..."
}

func optionalStringPointersEqual(left, right *string) bool {
	return activityOptionalStringValue(left) == activityOptionalStringValue(right)
}

func activityAssigneeValue(item domain.WorkItem) any {
	if item.AssigneeUserID != nil {
		return activityOptionalStringValue(item.AssigneeUserID)
	}
	return activityOptionalStringValue(item.AssigneeDisplayName)
}

func activityOptionalStringValue(value *string) any {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return trimmed
}

func optionalIntPointersEqual(left, right *int) bool {
	if left == nil || right == nil {
		return left == nil && right == nil
	}
	return *left == *right
}

func activityOptionalIntValue(value *int) any {
	if value == nil {
		return nil
	}
	return *value
}

func optionalTimePointersEqual(left, right *time.Time) bool {
	if left == nil || right == nil {
		return left == nil && right == nil
	}
	return left.Equal(*right)
}

func activityScheduleValue(item domain.WorkItem) map[string]any {
	return map[string]any{
		"start_time": activityOptionalTimeValue(item.StartTime),
		"end_time":   activityOptionalTimeValue(item.EndTime),
	}
}

func activityOptionalTimeValue(value *time.Time) any {
	if value == nil {
		return nil
	}
	return value.UTC().Format(time.RFC3339Nano)
}

func workItemArchived(item domain.WorkItem) bool {
	return item.ArchivedAt != nil
}

func (s *Service) MoveItem(actorID, projectID, itemID string, input MoveItemInput) (domain.WorkItem, error) {
	if _, _, err := s.requireProjectAccess(actorID, projectID); err != nil {
		return domain.WorkItem{}, err
	}

	var (
		item          domain.WorkItem
		found         bool
		validationErr error
		stageChanged  bool
	)
	if err := s.withWriteStore(func(s *Service) {
		existing, ok := s.store.Item(projectID, itemID)
		if !ok {
			return
		}
		found = true
		if _, ok := s.store.Stage(projectID, input.StageID); !ok {
			validationErr = ErrBadRequest
			return
		}
		nextItems, movedItem, ok := domain.ReorderWorkItemsForMove(
			s.store.Items(projectID),
			existing,
			input.StageID,
			normalizeOptionalID(input.BeforeItemID),
			s.progressForStage(projectID, input.StageID),
			s.store.Now(),
		)
		if !ok {
			validationErr = ErrBadRequest
			return
		}
		stageChanged = existing.StageID != movedItem.StageID
		for _, reorderedItem := range nextItems {
			s.store.PutItem(reorderedItem)
		}
		item = movedItem
		workItemID := item.ID
		s.addActivityLocked(projectID, workItemID, actorID, "item.moved", map[string]any{
			"item_id":        item.ID,
			"stage_id":       input.StageID,
			"before_item_id": normalizeOptionalID(input.BeforeItemID),
		})
		s.publishEvent(ws.Event{Type: "item.moved", ProjectID: projectID, Payload: item})
	}); err != nil {
		return domain.WorkItem{}, err
	}
	if validationErr != nil {
		return domain.WorkItem{}, validationErr
	}
	if !found {
		return domain.WorkItem{}, ErrNotFound
	}
	if item.ID == "" {
		return domain.WorkItem{}, ErrBadRequest
	}
	if stageChanged {
		s.sendWorkItemNotification(projectID, item.ID, actorID, "stage_change", "")
	} else {
		s.sendManagedProjectNotification(projectID, item.ID, &item, actorID, "task_update", "item.moved", "", newNotificationDeliveryExclusions())
	}
	return item, nil
}

func (s *Service) DuplicateItem(actorID, projectID, itemID string) (domain.WorkItem, error) {
	project, _, err := s.requireProjectAccess(actorID, projectID)
	if err != nil {
		return domain.WorkItem{}, err
	}

	var (
		item  domain.WorkItem
		found bool
	)
	if err := s.withWriteStore(func(s *Service) {
		existing, ok := s.store.Item(projectID, itemID)
		if !ok {
			return
		}
		found = true
		now := s.store.Now()
		item = domain.WorkItem{
			ID:                  s.store.NewID("itm"),
			ProjectID:           projectID,
			Key:                 s.store.NextWorkItemKey(project),
			Title:               domain.DuplicateWorkItemTitle(existing.Title),
			DescriptionJSON:     existing.DescriptionJSON,
			DescriptionText:     existing.DescriptionText,
			CreatorUserID:       actorID,
			AssigneeUserID:      cloneOptionalString(existing.AssigneeUserID),
			AssigneeDisplayName: cloneOptionalString(existing.AssigneeDisplayName),
			StageID:             existing.StageID,
			StartTime:           cloneOptionalTime(existing.StartTime),
			EndTime:             cloneOptionalTime(existing.EndTime),
			Priority:            existing.Priority,
			Labels:              append([]string{}, existing.Labels...),
			EstimatePoints:      cloneOptionalInt(existing.EstimatePoints),
			Blocked:             existing.Blocked,
			BlockedReason:       existing.BlockedReason,
			Progress:            s.progressForStage(projectID, existing.StageID),
			SortOrder:           domain.NextWorkItemSortOrder(s.store.Items(projectID), existing.StageID),
			CreatedAt:           now,
			UpdatedAt:           now,
		}
		s.store.PutItem(item)
		workItemID := item.ID
		s.addActivityLocked(projectID, workItemID, actorID, "item.created", map[string]any{
			"item_id":        item.ID,
			"source_item_id": existing.ID,
			"key":            item.Key,
			"title":          item.Title,
		})
		s.publishEvent(ws.Event{Type: "item.created", ProjectID: projectID, Payload: item})
	}); err != nil {
		return domain.WorkItem{}, err
	}
	if !found {
		return domain.WorkItem{}, ErrNotFound
	}
	if item.ID == "" {
		return domain.WorkItem{}, ErrBadRequest
	}
	if item.AssigneeUserID != nil {
		s.sendAssignmentNotification(projectID, item.ID, actorID, *item.AssigneeUserID)
	} else {
		s.sendManagedProjectNotification(projectID, item.ID, &item, actorID, "task_update", "item.created", "", newNotificationDeliveryExclusions())
	}
	return item, nil
}

func (s *Service) DeleteItem(actorID, projectID, itemID string) error {
	if _, _, err := s.requireProjectAccess(actorID, projectID); err != nil {
		return err
	}

	var (
		item        domain.WorkItem
		found       bool
		attachments []domain.Attachment
	)
	if err := s.withReadStore(func(s *Service) {
		existing, ok := s.store.Item(projectID, itemID)
		if !ok {
			return
		}
		found = true
		item = existing
		attachments = domain.AttachmentsForWorkItem(s.store.Attachments(projectID), itemID)
	}); err != nil {
		return err
	}
	if !found {
		return ErrNotFound
	}
	if err := s.deleteAttachmentBlobs(attachments); err != nil {
		return err
	}

	deleted := false
	if err := s.withWriteStore(func(s *Service) {
		existing, ok := s.store.Item(projectID, itemID)
		if !ok {
			return
		}
		deleted = true
		item = existing
		s.addActivityLocked(projectID, itemID, actorID, "item.deleted", map[string]any{
			"item_id": item.ID,
			"key":     item.Key,
			"title":   item.Title,
		})
		s.store.DeleteItem(projectID, itemID)
		s.publishEvent(ws.Event{
			Type:      "item.deleted",
			ProjectID: projectID,
			Payload: map[string]string{
				"item_id": item.ID,
				"key":     item.Key,
				"title":   item.Title,
			},
		})
	}); err != nil {
		return err
	}
	if !deleted {
		return ErrNotFound
	}
	s.sendManagedProjectNotification(projectID, item.ID, &item, actorID, "task_update", "item.deleted", "", newNotificationDeliveryExclusions())
	return nil
}

func (s *Service) deleteAttachmentBlobs(attachments []domain.Attachment) error {
	for _, attachment := range attachments {
		bucket := strings.TrimSpace(attachment.StorageBucket)
		objectPath := strings.TrimSpace(attachment.StoragePath)
		if bucket == "" || objectPath == "" {
			continue
		}
		if err := s.blobStorage.Delete(context.Background(), bucket, objectPath); err != nil {
			if errors.Is(err, blob.ErrUnavailable) {
				return ErrUnavailable
			}
			return err
		}
	}
	return nil
}

func (s *Service) cleanupUnreferencedDescriptionAttachments(projectID, itemID string) {
	var attachments []domain.Attachment
	if err := s.withReadStore(func(s *Service) {
		item, ok := s.store.Item(projectID, itemID)
		if !ok {
			return
		}
		attachments = domain.UnreferencedDescriptionAttachmentsForWorkItem(
			s.store.Attachments(projectID),
			item,
		)
	}); err != nil {
		s.logger.Warn("clean up description attachments", "project_id", projectID, "item_id", itemID, "error", err)
		return
	}
	if len(attachments) == 0 {
		return
	}
	if err := s.deleteAttachmentBlobs(attachments); err != nil {
		s.logger.Warn("clean up description attachments", "project_id", projectID, "item_id", itemID, "error", err)
		return
	}
	if err := s.withWriteStore(func(s *Service) {
		for _, attachment := range attachments {
			if !s.store.DeleteAttachment(projectID, itemID, attachment.ID) {
				continue
			}
			s.publishEvent(ws.Event{
				Type:      "attachment.deleted",
				ProjectID: projectID,
				Payload:   s.attachmentViewLocked(attachment),
			})
		}
	}); err != nil {
		s.logger.Warn("clean up description attachments", "project_id", projectID, "item_id", itemID, "error", err)
	}
}
