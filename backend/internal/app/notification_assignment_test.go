package app

import (
	"context"
	"strings"
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/mailer"
	"kompleteflow/backend/internal/push"
)

type recordingMailer struct {
	messages []mailer.Message
}

func (recorder *recordingMailer) Send(_ context.Context, message mailer.Message) error {
	recorder.messages = append(recorder.messages, message)
	return nil
}

type recordingPushSender struct {
	messages []push.Message
	tickets  []push.Ticket
}

func (recorder *recordingPushSender) Send(_ context.Context, messages []push.Message) ([]push.Ticket, error) {
	recorder.messages = append(recorder.messages, messages...)
	if recorder.tickets != nil {
		return recorder.tickets, nil
	}
	tickets := make([]push.Ticket, 0, len(messages))
	for _, message := range messages {
		tickets = append(tickets, push.Ticket{To: message.To, Status: "ok", ID: "ticket_123"})
	}
	return tickets, nil
}

func TestCreateItemSendsAssignmentEmailToAssignedUser(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	recorder := &recordingMailer{}
	service := NewService(
		persistence,
		nil,
		WithMailer(recorder),
		WithMailFromAddress("notify@kompleteflow.work"),
	)

	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:          "Ship assignment emails",
		AssigneeUserID: &assigneeID,
		Priority:       "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}

	if len(recorder.messages) != 1 {
		t.Fatalf("assignment emails = %d", len(recorder.messages))
	}

	message := recorder.messages[0]
	if got := strings.Join(message.To, ","); got != "member@example.com" {
		t.Fatalf("assignment recipient = %q", got)
	}
	if message.Subject != "ALP-1 was assigned to you in Alpha Delivery" {
		t.Fatalf("assignment subject = %q", message.Subject)
	}
	if !strings.Contains(message.TextBody, "Task: Ship assignment emails (ALP-1)") {
		t.Fatalf("assignment body = %q", message.TextBody)
	}
	if item.AssigneeUserID == nil || *item.AssigneeUserID != assigneeID {
		t.Fatalf("assignee_user_id = %#v", item.AssigneeUserID)
	}
}

func TestUpdateItemSendsAssignmentEmailWhenAssigneeChanges(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	recorder := &recordingMailer{}
	service := NewService(
		persistence,
		nil,
		WithMailer(recorder),
		WithMailFromAddress("notify@kompleteflow.work"),
	)

	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Reassign later",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	if len(recorder.messages) != 0 {
		t.Fatalf("unexpected create emails = %d", len(recorder.messages))
	}

	_, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		AssigneeUserID: OptionalString{Set: true, Value: &assigneeID},
	})
	if err != nil {
		t.Fatalf("update item: %v", err)
	}
	if len(recorder.messages) != 1 {
		t.Fatalf("assignment emails after reassignment = %d", len(recorder.messages))
	}

	renamed := "No reassignment"
	_, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		Title: OptionalString{Set: true, Value: &renamed},
	})
	if err != nil {
		t.Fatalf("update item title: %v", err)
	}
	if len(recorder.messages) != 1 {
		t.Fatalf("unexpected additional emails = %d", len(recorder.messages))
	}
}

func TestAssignmentEmailHonorsNotificationPreference(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	recorder := &recordingMailer{}
	service := NewService(
		persistence,
		nil,
		WithMailer(recorder),
		WithMailFromAddress("notify@kompleteflow.work"),
	)

	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:              assigneeID,
		EmailEnabled:        true,
		InviteEmails:        true,
		AssignmentEmails:    false,
		CommentEmails:       true,
		AttachmentEmails:    true,
		ProjectDigestEmails: false,
		UpdatedAt:           now,
	})

	_, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:          "Respect prefs",
		AssigneeUserID: &assigneeID,
		Priority:       "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}

	if len(recorder.messages) != 0 {
		t.Fatalf("assignment emails = %d", len(recorder.messages))
	}
}

func TestUpdateNotificationPreferencesPreservesAssignmentPreferenceWhenOmitted(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	user := domain.User{
		ID:        "usr_member",
		Username:  "member",
		Email:     "member@example.com",
		CreatedAt: now,
		UpdatedAt: now,
	}
	persistence.CreateUser(user)
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:                       user.ID,
		EmailEnabled:                 true,
		InviteEmails:                 true,
		AssignmentEmails:             false,
		CommentEmails:                true,
		AttachmentEmails:             true,
		ProjectDigestEmails:          false,
		StageChangeEmails:            false,
		ManagedProjectAccessEmails:   true,
		PushEnabled:                  true,
		InvitePush:                   true,
		AssignmentPush:               false,
		CommentPush:                  true,
		AttachmentPush:               true,
		StageChangePush:              false,
		ManagedProjectTaskUpdatePush: true,
		UpdatedAt:                    now,
	})

	nextCommentEmails := false
	nextProjectDigestEmails := true
	preferences, err := service.UpdateNotificationPreferences(user.ID, NotificationPreferencesInput{
		CommentEmails:       &nextCommentEmails,
		ProjectDigestEmails: &nextProjectDigestEmails,
	})
	if err != nil {
		t.Fatalf("update notification preferences: %v", err)
	}

	if preferences.AssignmentEmails {
		t.Fatalf("expected assignment emails to stay disabled")
	}
	if !preferences.EmailEnabled {
		t.Fatalf("expected email enabled to stay enabled")
	}
	if !preferences.InviteEmails {
		t.Fatalf("expected invite emails to stay enabled")
	}
	if preferences.CommentEmails {
		t.Fatalf("expected comment emails to be disabled")
	}
	if !preferences.AttachmentEmails {
		t.Fatalf("expected attachment emails to stay enabled")
	}
	if !preferences.ProjectDigestEmails {
		t.Fatalf("expected project digest emails to be enabled")
	}

	storedPreferences, ok := persistence.NotificationPreferences(user.ID)
	if !ok {
		t.Fatalf("expected stored preferences")
	}
	if storedPreferences.AssignmentEmails {
		t.Fatalf("stored assignment emails should stay disabled")
	}
	if !storedPreferences.EmailEnabled {
		t.Fatalf("stored email enabled should stay enabled")
	}
	if !storedPreferences.InviteEmails {
		t.Fatalf("stored invite emails should stay enabled")
	}
	if storedPreferences.CommentEmails {
		t.Fatalf("stored comment emails should be disabled")
	}
	if !storedPreferences.AttachmentEmails {
		t.Fatalf("stored attachment emails should stay enabled")
	}
	if !storedPreferences.ProjectDigestEmails {
		t.Fatalf("stored project digest emails should be enabled")
	}
	if storedPreferences.StageChangeEmails {
		t.Fatalf("stored stage change emails should stay disabled")
	}
	if storedPreferences.AssignmentPush {
		t.Fatalf("stored assignment push should stay disabled")
	}
	if storedPreferences.StageChangePush {
		t.Fatalf("stored stage change push should stay disabled")
	}
	if !storedPreferences.ManagedProjectAccessEmails {
		t.Fatalf("stored managed project access emails should stay enabled")
	}
	if !storedPreferences.ManagedProjectTaskUpdatePush {
		t.Fatalf("stored managed project task update push should stay enabled")
	}
}

func TestManagedProjectPreferencesDefaultOff(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	user := domain.User{
		ID:        "usr_manager",
		Username:  "manager",
		Email:     "manager@example.com",
		CreatedAt: now,
		UpdatedAt: now,
	}
	persistence.CreateUser(user)

	preferences, err := service.NotificationPreferences(user.ID)
	if err != nil {
		t.Fatalf("notification preferences: %v", err)
	}
	if preferences.ManagedProjectAssignmentEmails ||
		preferences.ManagedProjectCommentEmails ||
		preferences.ManagedProjectAttachmentEmails ||
		preferences.ManagedProjectStageChangeEmails ||
		preferences.ManagedProjectTaskUpdateEmails ||
		preferences.ManagedProjectAccessEmails ||
		preferences.ManagedProjectSettingsEmails ||
		preferences.ManagedProjectAssignmentPush ||
		preferences.ManagedProjectCommentPush ||
		preferences.ManagedProjectAttachmentPush ||
		preferences.ManagedProjectStageChangePush ||
		preferences.ManagedProjectTaskUpdatePush ||
		preferences.ManagedProjectAccessPush ||
		preferences.ManagedProjectSettingsPush {
		t.Fatalf("managed project preferences should default off: %#v", preferences)
	}
}

func TestRegisterAndUnregisterPushToken(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	user := domain.User{ID: "usr_member", Username: "member", Email: "member@example.com", CreatedAt: now, UpdatedAt: now}
	persistence.CreateUser(user)

	err := service.RegisterPushToken(user.ID, PushTokenRegistrationInput{
		Token:    "ExponentPushToken[abc123]",
		Platform: "ios",
	})
	if err != nil {
		t.Fatalf("register token: %v", err)
	}
	tokens := persistence.PushTokensForUser(user.ID)
	if len(tokens) != 1 || tokens[0].Token != "ExponentPushToken[abc123]" || tokens[0].Platform != "ios" {
		t.Fatalf("tokens = %#v", tokens)
	}

	if err := service.UnregisterPushToken(user.ID, PushTokenUnregistrationInput{Token: "ExponentPushToken[abc123]"}); err != nil {
		t.Fatalf("unregister token: %v", err)
	}
	if tokens := persistence.PushTokensForUser(user.ID); len(tokens) != 0 {
		t.Fatalf("tokens after unregister = %#v", tokens)
	}
}

func TestStageChangeSendsEmailAndPushToTrackedUsers(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	mailerRecorder := &recordingMailer{}
	pushRecorder := &recordingPushSender{}
	service := NewService(
		persistence,
		nil,
		WithMailer(mailerRecorder),
		WithMailFromAddress("notify@kompleteflow.work"),
		WithPushSender(pushRecorder),
	)

	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)
	persistence.UpsertPushToken(domain.PushToken{
		Token:      "ExponentPushToken[member]",
		UserID:     assigneeID,
		Platform:   "ios",
		Enabled:    true,
		CreatedAt:  now,
		UpdatedAt:  now,
		LastSeenAt: now,
	})
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:              assigneeID,
		EmailEnabled:        true,
		InviteEmails:        true,
		AssignmentEmails:    true,
		CommentEmails:       true,
		AttachmentEmails:    true,
		ProjectDigestEmails: false,
		StageChangeEmails:   true,
		PushEnabled:         true,
		InvitePush:          true,
		AssignmentPush:      true,
		CommentPush:         true,
		AttachmentPush:      true,
		StageChangePush:     true,
		UpdatedAt:           now,
	})

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:          "Move me",
		AssigneeUserID: &assigneeID,
		Priority:       "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	mailerRecorder.messages = nil
	pushRecorder.messages = nil

	_, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		StageID: OptionalString{Set: true, Value: stringPtr("stg_done")},
	})
	if err != nil {
		t.Fatalf("update item stage: %v", err)
	}

	if len(mailerRecorder.messages) != 1 {
		t.Fatalf("stage emails = %d", len(mailerRecorder.messages))
	}
	if got := mailerRecorder.messages[0].Subject; got != "ALP-1 moved to Done in Alpha Delivery" {
		t.Fatalf("stage email subject = %q", got)
	}
	if len(pushRecorder.messages) != 1 {
		t.Fatalf("stage pushes = %d", len(pushRecorder.messages))
	}
	pushMessage := pushRecorder.messages[0]
	if pushMessage.To != "ExponentPushToken[member]" {
		t.Fatalf("push token = %q", pushMessage.To)
	}
	if pushMessage.Data["kind"] != "stage_change" || pushMessage.Data["project_id"] != projectID || pushMessage.Data["work_item_id"] != item.ID {
		t.Fatalf("push data = %#v", pushMessage.Data)
	}
}

func TestAndroidPushMessagesUseHighPriority(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	pushRecorder := &recordingPushSender{}
	service := NewService(persistence, nil, WithPushSender(pushRecorder))

	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)
	persistence.UpsertPushToken(domain.PushToken{
		Token:      "ExponentPushToken[android-member]",
		UserID:     assigneeID,
		Platform:   "android",
		Enabled:    true,
		CreatedAt:  now,
		UpdatedAt:  now,
		LastSeenAt: now,
	})
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:              assigneeID,
		EmailEnabled:        true,
		InviteEmails:        true,
		AssignmentEmails:    true,
		CommentEmails:       true,
		AttachmentEmails:    true,
		ProjectDigestEmails: false,
		StageChangeEmails:   true,
		PushEnabled:         true,
		InvitePush:          true,
		AssignmentPush:      true,
		CommentPush:         true,
		AttachmentPush:      true,
		StageChangePush:     true,
		UpdatedAt:           now,
	})

	_, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:          "Android alert",
		AssigneeUserID: &assigneeID,
		Priority:       "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}

	if len(pushRecorder.messages) != 1 {
		t.Fatalf("assignment pushes = %d", len(pushRecorder.messages))
	}
	pushMessage := pushRecorder.messages[0]
	if pushMessage.Priority != "high" {
		t.Fatalf("push priority = %q", pushMessage.Priority)
	}
	if pushMessage.ChannelID != androidWorkflowUpdatesChannelID {
		t.Fatalf("push channel id = %q", pushMessage.ChannelID)
	}
}

func TestMoveItemSkipsPushForSameStageReorder(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	pushRecorder := &recordingPushSender{}
	service := NewService(persistence, nil, WithPushSender(pushRecorder))

	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)
	persistence.UpsertPushToken(domain.PushToken{
		Token:      "ExponentPushToken[member]",
		UserID:     assigneeID,
		Platform:   "ios",
		Enabled:    true,
		CreatedAt:  now,
		UpdatedAt:  now,
		LastSeenAt: now,
	})
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:              assigneeID,
		EmailEnabled:        true,
		InviteEmails:        true,
		AssignmentEmails:    true,
		CommentEmails:       true,
		AttachmentEmails:    true,
		ProjectDigestEmails: false,
		StageChangeEmails:   true,
		PushEnabled:         true,
		InvitePush:          true,
		AssignmentPush:      true,
		CommentPush:         true,
		AttachmentPush:      true,
		StageChangePush:     true,
		UpdatedAt:           now,
	})
	first, err := service.CreateItem(actorID, projectID, CreateItemInput{Title: "First", AssigneeUserID: &assigneeID, Priority: "medium"})
	if err != nil {
		t.Fatalf("create first: %v", err)
	}
	second, err := service.CreateItem(actorID, projectID, CreateItemInput{Title: "Second", AssigneeUserID: &assigneeID, Priority: "medium"})
	if err != nil {
		t.Fatalf("create second: %v", err)
	}
	pushRecorder.messages = nil

	if _, err := service.MoveItem(actorID, projectID, second.ID, MoveItemInput{StageID: "stg_backlog", BeforeItemID: &first.ID}); err != nil {
		t.Fatalf("move within same stage: %v", err)
	}
	if len(pushRecorder.messages) != 0 {
		t.Fatalf("same-stage push messages = %#v", pushRecorder.messages)
	}
}

func TestPushDeliveryDisablesDeviceNotRegisteredToken(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	pushRecorder := &recordingPushSender{
		tickets: []push.Ticket{{To: "ExponentPushToken[member]", Status: "error", Error: "DeviceNotRegistered"}},
	}
	service := NewService(persistence, nil, WithPushSender(pushRecorder))

	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)
	persistence.UpsertPushToken(domain.PushToken{
		Token:      "ExponentPushToken[member]",
		UserID:     assigneeID,
		Platform:   "ios",
		Enabled:    true,
		CreatedAt:  now,
		UpdatedAt:  now,
		LastSeenAt: now,
	})
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:              assigneeID,
		EmailEnabled:        true,
		InviteEmails:        true,
		AssignmentEmails:    true,
		CommentEmails:       true,
		AttachmentEmails:    true,
		ProjectDigestEmails: false,
		StageChangeEmails:   true,
		PushEnabled:         true,
		InvitePush:          true,
		AssignmentPush:      true,
		CommentPush:         true,
		AttachmentPush:      true,
		StageChangePush:     true,
		UpdatedAt:           now,
	})

	_, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:          "Disable stale token",
		AssigneeUserID: &assigneeID,
		Priority:       "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	if tokens := persistence.PushTokensForUser(assigneeID); len(tokens) != 0 {
		t.Fatalf("expected stale token disabled, tokens = %#v", tokens)
	}
}

func TestManagedProjectCommentNotificationsRequireOwnerOrManager(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	mailerRecorder := &recordingMailer{}
	pushRecorder := &recordingPushSender{}
	service := NewService(
		persistence,
		nil,
		WithMailer(mailerRecorder),
		WithMailFromAddress("notify@kompleteflow.work"),
		WithPushSender(pushRecorder),
	)

	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)
	managerID := seedProjectNotificationRecipient(persistence, now, projectID, "usr_manager", "manager@example.com", domain.ProjectRoleManager)
	memberID := seedProjectNotificationRecipient(persistence, now, projectID, "usr_observer", "observer@example.com", domain.ProjectRoleMember)
	for _, userID := range []string{managerID, memberID} {
		persistence.UpsertPushToken(domain.PushToken{
			Token:      "ExponentPushToken[" + userID + "]",
			UserID:     userID,
			Platform:   "ios",
			Enabled:    true,
			CreatedAt:  now,
			UpdatedAt:  now,
			LastSeenAt: now,
		})
		persistence.SetNotificationPreferences(domain.NotificationPreferences{
			UserID:                      userID,
			EmailEnabled:                true,
			InviteEmails:                true,
			AssignmentEmails:            true,
			CommentEmails:               true,
			AttachmentEmails:            true,
			ProjectDigestEmails:         false,
			StageChangeEmails:           true,
			ManagedProjectCommentEmails: true,
			PushEnabled:                 true,
			InvitePush:                  true,
			AssignmentPush:              true,
			CommentPush:                 true,
			AttachmentPush:              true,
			StageChangePush:             true,
			ManagedProjectCommentPush:   true,
			UpdatedAt:                   now,
		})
	}

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Managed comment",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	mailerRecorder.messages = nil
	pushRecorder.messages = nil

	if _, err := service.AddComment(actorID, projectID, item.ID, CommentInput{Body: "Please review"}); err != nil {
		t.Fatalf("add comment: %v", err)
	}

	if len(mailerRecorder.messages) != 1 {
		t.Fatalf("managed comment emails = %d, messages = %#v", len(mailerRecorder.messages), mailerRecorder.messages)
	}
	if got := strings.Join(mailerRecorder.messages[0].To, ","); got != "manager@example.com" {
		t.Fatalf("managed comment recipient = %q", got)
	}
	if len(pushRecorder.messages) != 1 {
		t.Fatalf("managed comment pushes = %d, messages = %#v", len(pushRecorder.messages), pushRecorder.messages)
	}
	if pushRecorder.messages[0].To != "ExponentPushToken["+managerID+"]" {
		t.Fatalf("managed comment push recipient = %q", pushRecorder.messages[0].To)
	}
}

func TestManagedProjectNotificationsExcludeActor(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	recorder := &recordingMailer{}
	service := NewService(
		persistence,
		nil,
		WithMailer(recorder),
		WithMailFromAddress("notify@kompleteflow.work"),
	)

	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)
	persistence.SetProjectMembership(domain.ProjectMembership{
		ProjectID:  projectID,
		UserID:     actorID,
		Role:       domain.ProjectRoleManager,
		CreatedAt:  now,
		UpdatedAt:  now,
		InvitedBy:  actorID,
		InvitedVia: "project",
	})
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:                         actorID,
		EmailEnabled:                   true,
		InviteEmails:                   true,
		AssignmentEmails:               true,
		CommentEmails:                  true,
		AttachmentEmails:               true,
		ProjectDigestEmails:            false,
		StageChangeEmails:              true,
		ManagedProjectTaskUpdateEmails: true,
		UpdatedAt:                      now,
	})

	_, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Actor excluded",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	if len(recorder.messages) != 0 {
		t.Fatalf("actor should not receive managed notifications: %#v", recorder.messages)
	}
}

func TestManagedProjectNotificationsDoNotDuplicateDirectDelivery(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	mailerRecorder := &recordingMailer{}
	pushRecorder := &recordingPushSender{}
	service := NewService(
		persistence,
		nil,
		WithMailer(mailerRecorder),
		WithMailFromAddress("notify@kompleteflow.work"),
		WithPushSender(pushRecorder),
	)

	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)
	managerID := seedProjectNotificationRecipient(persistence, now, projectID, "usr_manager", "manager@example.com", domain.ProjectRoleManager)
	persistence.UpsertPushToken(domain.PushToken{
		Token:      "ExponentPushToken[manager]",
		UserID:     managerID,
		Platform:   "ios",
		Enabled:    true,
		CreatedAt:  now,
		UpdatedAt:  now,
		LastSeenAt: now,
	})
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:                         managerID,
		EmailEnabled:                   true,
		InviteEmails:                   true,
		AssignmentEmails:               true,
		CommentEmails:                  true,
		AttachmentEmails:               true,
		ProjectDigestEmails:            false,
		StageChangeEmails:              true,
		ManagedProjectAssignmentEmails: true,
		PushEnabled:                    true,
		InvitePush:                     true,
		AssignmentPush:                 true,
		CommentPush:                    true,
		AttachmentPush:                 true,
		StageChangePush:                true,
		ManagedProjectAssignmentPush:   true,
		UpdatedAt:                      now,
	})

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Assign once",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	mailerRecorder.messages = nil
	pushRecorder.messages = nil

	if _, err := service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		AssigneeUserID: OptionalString{Set: true, Value: &managerID},
	}); err != nil {
		t.Fatalf("assign item: %v", err)
	}

	if len(mailerRecorder.messages) != 1 {
		t.Fatalf("assignment emails = %d, messages = %#v", len(mailerRecorder.messages), mailerRecorder.messages)
	}
	if len(pushRecorder.messages) != 1 {
		t.Fatalf("assignment pushes = %d, messages = %#v", len(pushRecorder.messages), pushRecorder.messages)
	}
}

func seedAssignmentNotificationFixture(persistence *testStore, now time.Time) (actorID string, assigneeID string, projectID string) {
	for _, user := range []domain.User{
		{ID: "usr_admin", Username: "admin", Email: "admin@example.com", CreatedAt: now, UpdatedAt: now},
		{ID: "usr_member", Username: "member", Email: "member@example.com", CreatedAt: now, UpdatedAt: now},
	} {
		persistence.CreateUser(user)
	}

	persistence.CreateCompany(domain.Company{
		ID:        "org_alpha",
		Name:      "Alpha",
		Slug:      "alpha",
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.SetCompanyMembership(domain.CompanyMembership{
		CompanyID: "org_alpha",
		UserID:    "usr_admin",
		Role:      domain.CompanyRoleAdmin,
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.SetCompanyMembership(domain.CompanyMembership{
		CompanyID: "org_alpha",
		UserID:    "usr_member",
		Role:      domain.CompanyRoleUser,
		CreatedAt: now,
		UpdatedAt: now,
	})

	persistence.CreateProject(domain.Project{
		ID:          "prj_alpha",
		CompanyID:   "org_alpha",
		Name:        "Alpha Delivery",
		KeyPrefix:   "ALP",
		Description: "Alpha project",
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	persistence.SetProjectMembership(domain.ProjectMembership{
		ProjectID:  "prj_alpha",
		UserID:     "usr_member",
		Role:       domain.ProjectRoleMember,
		CreatedAt:  now,
		UpdatedAt:  now,
		InvitedBy:  "usr_admin",
		InvitedVia: "project",
	})
	persistence.SetStages("prj_alpha", []domain.Stage{
		{
			ID:        "stg_backlog",
			ProjectID: "prj_alpha",
			Name:      "Backlog",
			Order:     0,
			Category:  domain.StageCategoryBacklog,
			CreatedAt: now,
			UpdatedAt: now,
		},
		{
			ID:        "stg_done",
			ProjectID: "prj_alpha",
			Name:      "Done",
			Order:     1,
			Category:  domain.StageCategoryDone,
			CreatedAt: now,
			UpdatedAt: now,
		},
	})

	return "usr_admin", "usr_member", "prj_alpha"
}

func seedProjectNotificationRecipient(
	persistence *testStore,
	now time.Time,
	projectID string,
	userID string,
	email string,
	role domain.ProjectRole,
) string {
	persistence.CreateUser(domain.User{
		ID:        userID,
		Username:  strings.TrimPrefix(userID, "usr_"),
		Email:     email,
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.SetCompanyMembership(domain.CompanyMembership{
		CompanyID: "org_alpha",
		UserID:    userID,
		Role:      domain.CompanyRoleUser,
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.SetProjectMembership(domain.ProjectMembership{
		ProjectID:  projectID,
		UserID:     userID,
		Role:       role,
		CreatedAt:  now,
		UpdatedAt:  now,
		InvitedBy:  "usr_admin",
		InvitedVia: "project",
	})
	return userID
}

func stringPtr(value string) *string {
	return &value
}
