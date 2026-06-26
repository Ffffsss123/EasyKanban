package app

import (
	"context"
	"fmt"
	"strings"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/mailer"
	"kompleteflow/backend/internal/push"
)

const androidWorkflowUpdatesChannelID = "workflow-updates-v2"

type notificationDeliveryExclusions struct {
	email map[string]struct{}
	push  map[string]struct{}
}

func newNotificationDeliveryExclusions() notificationDeliveryExclusions {
	return notificationDeliveryExclusions{
		email: map[string]struct{}{},
		push:  map[string]struct{}{},
	}
}

func (s *Service) notificationPreferencesLocked(user domain.User) domain.NotificationPreferences {
	if preferences, ok := s.store.NotificationPreferences(user.ID); ok {
		if strings.TrimSpace(user.Email) == "" {
			preferences.EmailEnabled = false
		}
		return preferences
	}
	return domain.NotificationPreferences{
		UserID:              user.ID,
		EmailEnabled:        strings.TrimSpace(user.Email) != "",
		InviteEmails:        true,
		AssignmentEmails:    true,
		CommentEmails:       true,
		AttachmentEmails:    true,
		ProjectDigestEmails: false,
		StageChangeEmails:   true,
		PushEnabled:         false,
		InvitePush:          true,
		AssignmentPush:      true,
		CommentPush:         true,
		AttachmentPush:      true,
		StageChangePush:     true,
		UpdatedAt:           user.UpdatedAt,
	}
}

func (s *Service) sendProjectInviteNotification(project domain.Project, recipientUserID string, role domain.ProjectRole) {
	var message *mailer.Message
	var pushMessages []push.Message
	_ = s.withReadStore(func(s *Service) {
		user, ok := s.store.User(recipientUserID)
		if !ok {
			return
		}
		preferences := s.notificationPreferencesLocked(user)
		if preferences.EmailEnabled && preferences.InviteEmails && strings.TrimSpace(user.Email) != "" {
			message = &mailer.Message{
				From:     s.mailFromAddress,
				To:       []string{user.Email},
				Subject:  fmt.Sprintf("You were added to %s", project.Name),
				TextBody: domain.BuildProjectInviteBody(user, project, role),
			}
		}
		if preferences.PushEnabled && domain.PushNotificationKindEnabled(preferences, "invite") {
			pushMessages = append(pushMessages, s.pushMessagesForUserLocked(user.ID, push.Message{
				Title: fmt.Sprintf("You were added to %s", project.Name),
				Body:  fmt.Sprintf("Role: %s", domain.ProjectRoleLabel(role)),
				Data: map[string]string{
					"kind":       "project_invite",
					"project_id": project.ID,
				},
				Sound: "default",
			})...)
		}
	})
	if message != nil {
		_ = s.mailer.Send(context.Background(), *message)
	}
	s.sendPushMessages(pushMessages)
}

func (s *Service) sendAssignmentNotification(projectID, itemID, actorID, recipientUserID string) {
	recipientUserID = strings.TrimSpace(recipientUserID)
	if recipientUserID == "" {
		return
	}

	var message *mailer.Message
	var pushMessages []push.Message
	exclusions := newNotificationDeliveryExclusions()
	if recipientUserID != actorID {
		_ = s.withReadStore(func(s *Service) {
			project, ok := s.store.Project(projectID)
			if !ok {
				return
			}
			item, ok := s.store.Item(projectID, itemID)
			if !ok {
				return
			}
			recipient, ok := s.store.User(recipientUserID)
			if !ok {
				return
			}
			preferences := s.notificationPreferencesLocked(recipient)
			actor, _ := s.store.User(actorID)
			if preferences.EmailEnabled && domain.NotificationKindEnabled(preferences, "assignment") && strings.TrimSpace(recipient.Email) != "" {
				message = &mailer.Message{
					From:     s.mailFromAddress,
					To:       []string{recipient.Email},
					Subject:  domain.BuildNotificationSubject("assignment", project, item),
					TextBody: domain.BuildNotificationBody("assignment", project, item, actor, recipient, ""),
				}
				exclusions.email[recipient.ID] = struct{}{}
			}
			if preferences.PushEnabled && domain.PushNotificationKindEnabled(preferences, "assignment") {
				nextPushMessages := s.pushMessagesForUserLocked(recipient.ID, push.Message{
					Title: domain.BuildNotificationSubject("assignment", project, item),
					Body:  domain.BuildPushNotificationBody("assignment", project, item, actor, ""),
					Data:  workItemPushData("assignment", projectID, itemID),
					Sound: "default",
				})
				if len(nextPushMessages) > 0 {
					exclusions.push[recipient.ID] = struct{}{}
					pushMessages = append(pushMessages, nextPushMessages...)
				}
			}
		})
	}

	if message != nil {
		_ = s.mailer.Send(context.Background(), *message)
	}
	s.sendPushMessages(pushMessages)
	s.sendManagedProjectNotification(projectID, itemID, nil, actorID, "assignment", "item.updated", "", exclusions)
}

func (s *Service) sendWorkItemNotification(projectID, itemID, actorID, kind, detail string) {
	var messages []mailer.Message
	var pushMessages []push.Message
	exclusions := newNotificationDeliveryExclusions()
	_ = s.withReadStore(func(s *Service) {
		project, ok := s.store.Project(projectID)
		if !ok {
			return
		}
		item, ok := s.store.Item(projectID, itemID)
		if !ok {
			return
		}
		actor, _ := s.store.User(actorID)
		notificationDetail := strings.TrimSpace(detail)
		itemForMessage := item
		if kind == "stage_change" {
			stageLabel := item.StageID
			if stage, ok := s.store.Stage(projectID, item.StageID); ok {
				stageLabel = stage.Name
			}
			notificationDetail = stageLabel
			itemForMessage.StageID = stageLabel
		}

		recipients := map[string]struct{}{}
		recipients[item.CreatorUserID] = struct{}{}
		if item.AssigneeUserID != nil {
			recipients[*item.AssigneeUserID] = struct{}{}
		}
		delete(recipients, actorID)

		recipientIDs := make([]string, 0, len(recipients))
		for userID := range recipients {
			recipientIDs = append(recipientIDs, userID)
		}
		usersByID := s.store.UsersByIDs(recipientIDs)

		for userID := range recipients {
			user, ok := usersByID[userID]
			if !ok {
				continue
			}
			preferences := s.notificationPreferencesLocked(user)
			if preferences.EmailEnabled && domain.NotificationKindEnabled(preferences, kind) && strings.TrimSpace(user.Email) != "" {
				messages = append(messages, mailer.Message{
					From:    s.mailFromAddress,
					To:      []string{user.Email},
					Subject: domain.BuildNotificationSubject(kind, project, itemForMessage),
					TextBody: domain.BuildNotificationBody(
						kind,
						project,
						item,
						actor,
						user,
						notificationDetail,
					),
				})
				exclusions.email[user.ID] = struct{}{}
			}
			if preferences.PushEnabled && domain.PushNotificationKindEnabled(preferences, kind) {
				nextPushMessages := s.pushMessagesForUserLocked(user.ID, push.Message{
					Title: domain.BuildNotificationSubject(kind, project, itemForMessage),
					Body:  domain.BuildPushNotificationBody(kind, project, item, actor, notificationDetail),
					Data:  workItemPushData(kind, projectID, itemID),
					Sound: "default",
				})
				if len(nextPushMessages) > 0 {
					exclusions.push[user.ID] = struct{}{}
					pushMessages = append(pushMessages, nextPushMessages...)
				}
			}
		}
	})

	for _, message := range messages {
		_ = s.mailer.Send(context.Background(), message)
	}
	s.sendPushMessages(pushMessages)
	s.sendManagedProjectNotification(projectID, itemID, nil, actorID, kind, workItemNotificationEventKind(kind), detail, exclusions)
}

func workItemNotificationEventKind(kind string) string {
	switch kind {
	case "comment":
		return "comment.created"
	case "attachment":
		return "attachment.uploaded"
	case "stage_change":
		return "item.moved"
	default:
		return "item.updated"
	}
}

func (s *Service) sendManagedProjectNotification(
	projectID string,
	itemID string,
	itemSnapshot *domain.WorkItem,
	actorID string,
	kind string,
	eventKind string,
	detail string,
	exclusions notificationDeliveryExclusions,
) {
	var messages []mailer.Message
	var pushMessages []push.Message
	_ = s.withReadStore(func(s *Service) {
		project, ok := s.store.Project(projectID)
		if !ok {
			return
		}
		actor, _ := s.store.User(actorID)
		var item *domain.WorkItem
		if itemSnapshot != nil {
			nextItem := *itemSnapshot
			item = &nextItem
		} else if itemID != "" {
			if loadedItem, ok := s.store.Item(projectID, itemID); ok {
				item = &loadedItem
			}
		}
		notificationDetail := strings.TrimSpace(detail)
		if kind == "stage_change" && item != nil && notificationDetail == "" {
			stageLabel := item.StageID
			if stage, ok := s.store.Stage(projectID, item.StageID); ok {
				stageLabel = stage.Name
			}
			notificationDetail = stageLabel
		}

		recipients := map[string]struct{}{}
		for _, membership := range s.store.ProjectMembers(projectID) {
			if membership.Role == domain.ProjectRoleOwner || membership.Role == domain.ProjectRoleManager {
				recipients[membership.UserID] = struct{}{}
			}
		}
		delete(recipients, actorID)
		if len(recipients) == 0 {
			return
		}

		recipientIDs := make([]string, 0, len(recipients))
		for userID := range recipients {
			recipientIDs = append(recipientIDs, userID)
		}
		usersByID := s.store.UsersByIDs(recipientIDs)

		for userID := range recipients {
			user, ok := usersByID[userID]
			if !ok {
				continue
			}
			preferences := s.notificationPreferencesLocked(user)
			if _, excluded := exclusions.email[userID]; !excluded && preferences.EmailEnabled && domain.ManagedProjectNotificationKindEnabled(preferences, kind) && strings.TrimSpace(user.Email) != "" {
				messages = append(messages, mailer.Message{
					From:     s.mailFromAddress,
					To:       []string{user.Email},
					Subject:  domain.BuildManagedProjectNotificationSubject(kind, eventKind, project, item, notificationDetail),
					TextBody: domain.BuildManagedProjectNotificationBody(kind, eventKind, project, item, actor, user, notificationDetail),
				})
			}
			if _, excluded := exclusions.push[userID]; !excluded && preferences.PushEnabled && domain.ManagedProjectPushNotificationKindEnabled(preferences, kind) {
				data := managedProjectPushData(kind, eventKind, projectID, "")
				if item != nil && eventKind != "item.deleted" {
					data["work_item_id"] = item.ID
				}
				pushMessages = append(pushMessages, s.pushMessagesForUserLocked(user.ID, push.Message{
					Title: domain.BuildManagedProjectNotificationSubject(kind, eventKind, project, item, notificationDetail),
					Body:  domain.BuildManagedProjectPushNotificationBody(kind, eventKind, project, item, actor, notificationDetail),
					Data:  data,
					Sound: "default",
				})...)
			}
		}
	})

	for _, message := range messages {
		_ = s.mailer.Send(context.Background(), message)
	}
	s.sendPushMessages(pushMessages)
}

func (s *Service) pushMessagesForUserLocked(userID string, template push.Message) []push.Message {
	tokens := s.store.PushTokensForUser(userID)
	messages := make([]push.Message, 0, len(tokens))
	for _, token := range tokens {
		if !token.Enabled {
			continue
		}
		message := template
		message.To = token.Token
		applyPushPlatformDefaults(&message, token.Platform)
		messages = append(messages, message)
	}
	return messages
}

func applyPushPlatformDefaults(message *push.Message, platform string) {
	if strings.EqualFold(platform, "android") {
		if message.Priority == "" {
			message.Priority = "high"
		}
		if message.ChannelID == "" {
			message.ChannelID = androidWorkflowUpdatesChannelID
		}
	}
}

func (s *Service) sendPushMessages(messages []push.Message) {
	if len(messages) == 0 {
		return
	}
	tickets, err := s.pushSender.Send(context.Background(), messages)
	if err != nil {
		s.logger.Warn("send push notifications", "error", err)
		return
	}
	for _, ticket := range tickets {
		if ticket.DeviceNotRegistered() {
			s.disablePushToken(ticket.To)
			continue
		}
		if ticket.Status == "error" {
			s.logger.Warn("push notification ticket error", "error", ticket.Error, "message", ticket.Message)
		}
	}
}

func (s *Service) disablePushToken(token string) {
	token = strings.TrimSpace(token)
	if token == "" {
		return
	}
	_ = s.withWriteStore(func(s *Service) {
		s.store.SetPushTokenEnabled(token, false, s.store.Now())
	})
}

func workItemPushData(kind, projectID, itemID string) map[string]string {
	return map[string]string{
		"kind":         kind,
		"project_id":   projectID,
		"work_item_id": itemID,
	}
}

func managedProjectPushData(kind, eventKind, projectID, itemID string) map[string]string {
	data := map[string]string{
		"kind":       "managed_project_" + kind,
		"event_kind": eventKind,
		"project_id": projectID,
	}
	if itemID != "" {
		data["work_item_id"] = itemID
	}
	return data
}
