package app

import (
	"strings"

	"kompleteflow/backend/internal/domain"
)

func (s *Service) NotificationPreferences(actorID string) (domain.NotificationPreferences, error) {
	var (
		user        domain.User
		preferences domain.NotificationPreferences
		found       bool
	)
	if err := s.withReadStore(func(s *Service) {
		user, found = s.store.User(actorID)
		if !found {
			return
		}
		preferences = s.notificationPreferencesLocked(user)
	}); err != nil {
		return domain.NotificationPreferences{}, err
	}
	if !found {
		return domain.NotificationPreferences{}, ErrUnauthorized
	}
	return preferences, nil
}

func (s *Service) UpdateNotificationPreferences(actorID string, input NotificationPreferencesInput) (domain.NotificationPreferences, error) {
	var preferences domain.NotificationPreferences
	if err := s.withWriteStore(func(s *Service) {
		user, ok := s.store.User(actorID)
		if !ok {
			return
		}
		currentPreferences := s.notificationPreferencesLocked(user)
		emailEnabled := currentPreferences.EmailEnabled
		if input.EmailEnabled != nil {
			emailEnabled = *input.EmailEnabled
		}
		inviteEmails := currentPreferences.InviteEmails
		if input.InviteEmails != nil {
			inviteEmails = *input.InviteEmails
		}
		assignmentEmails := currentPreferences.AssignmentEmails
		if input.AssignmentEmails != nil {
			assignmentEmails = *input.AssignmentEmails
		}
		commentEmails := currentPreferences.CommentEmails
		if input.CommentEmails != nil {
			commentEmails = *input.CommentEmails
		}
		attachmentEmails := currentPreferences.AttachmentEmails
		if input.AttachmentEmails != nil {
			attachmentEmails = *input.AttachmentEmails
		}
		projectDigestEmails := currentPreferences.ProjectDigestEmails
		if input.ProjectDigestEmails != nil {
			projectDigestEmails = *input.ProjectDigestEmails
		}
		stageChangeEmails := currentPreferences.StageChangeEmails
		if input.StageChangeEmails != nil {
			stageChangeEmails = *input.StageChangeEmails
		}
		managedProjectAssignmentEmails := currentPreferences.ManagedProjectAssignmentEmails
		if input.ManagedProjectAssignmentEmails != nil {
			managedProjectAssignmentEmails = *input.ManagedProjectAssignmentEmails
		}
		managedProjectCommentEmails := currentPreferences.ManagedProjectCommentEmails
		if input.ManagedProjectCommentEmails != nil {
			managedProjectCommentEmails = *input.ManagedProjectCommentEmails
		}
		managedProjectAttachmentEmails := currentPreferences.ManagedProjectAttachmentEmails
		if input.ManagedProjectAttachmentEmails != nil {
			managedProjectAttachmentEmails = *input.ManagedProjectAttachmentEmails
		}
		managedProjectStageChangeEmails := currentPreferences.ManagedProjectStageChangeEmails
		if input.ManagedProjectStageChangeEmails != nil {
			managedProjectStageChangeEmails = *input.ManagedProjectStageChangeEmails
		}
		managedProjectTaskUpdateEmails := currentPreferences.ManagedProjectTaskUpdateEmails
		if input.ManagedProjectTaskUpdateEmails != nil {
			managedProjectTaskUpdateEmails = *input.ManagedProjectTaskUpdateEmails
		}
		managedProjectAccessEmails := currentPreferences.ManagedProjectAccessEmails
		if input.ManagedProjectAccessEmails != nil {
			managedProjectAccessEmails = *input.ManagedProjectAccessEmails
		}
		managedProjectSettingsEmails := currentPreferences.ManagedProjectSettingsEmails
		if input.ManagedProjectSettingsEmails != nil {
			managedProjectSettingsEmails = *input.ManagedProjectSettingsEmails
		}
		pushEnabled := currentPreferences.PushEnabled
		if input.PushEnabled != nil {
			pushEnabled = *input.PushEnabled
		}
		invitePush := currentPreferences.InvitePush
		if input.InvitePush != nil {
			invitePush = *input.InvitePush
		}
		assignmentPush := currentPreferences.AssignmentPush
		if input.AssignmentPush != nil {
			assignmentPush = *input.AssignmentPush
		}
		commentPush := currentPreferences.CommentPush
		if input.CommentPush != nil {
			commentPush = *input.CommentPush
		}
		attachmentPush := currentPreferences.AttachmentPush
		if input.AttachmentPush != nil {
			attachmentPush = *input.AttachmentPush
		}
		stageChangePush := currentPreferences.StageChangePush
		if input.StageChangePush != nil {
			stageChangePush = *input.StageChangePush
		}
		managedProjectAssignmentPush := currentPreferences.ManagedProjectAssignmentPush
		if input.ManagedProjectAssignmentPush != nil {
			managedProjectAssignmentPush = *input.ManagedProjectAssignmentPush
		}
		managedProjectCommentPush := currentPreferences.ManagedProjectCommentPush
		if input.ManagedProjectCommentPush != nil {
			managedProjectCommentPush = *input.ManagedProjectCommentPush
		}
		managedProjectAttachmentPush := currentPreferences.ManagedProjectAttachmentPush
		if input.ManagedProjectAttachmentPush != nil {
			managedProjectAttachmentPush = *input.ManagedProjectAttachmentPush
		}
		managedProjectStageChangePush := currentPreferences.ManagedProjectStageChangePush
		if input.ManagedProjectStageChangePush != nil {
			managedProjectStageChangePush = *input.ManagedProjectStageChangePush
		}
		managedProjectTaskUpdatePush := currentPreferences.ManagedProjectTaskUpdatePush
		if input.ManagedProjectTaskUpdatePush != nil {
			managedProjectTaskUpdatePush = *input.ManagedProjectTaskUpdatePush
		}
		managedProjectAccessPush := currentPreferences.ManagedProjectAccessPush
		if input.ManagedProjectAccessPush != nil {
			managedProjectAccessPush = *input.ManagedProjectAccessPush
		}
		managedProjectSettingsPush := currentPreferences.ManagedProjectSettingsPush
		if input.ManagedProjectSettingsPush != nil {
			managedProjectSettingsPush = *input.ManagedProjectSettingsPush
		}
		preferences = domain.NotificationPreferences{
			UserID:                          actorID,
			EmailEnabled:                    emailEnabled,
			InviteEmails:                    inviteEmails,
			AssignmentEmails:                assignmentEmails,
			CommentEmails:                   commentEmails,
			AttachmentEmails:                attachmentEmails,
			ProjectDigestEmails:             projectDigestEmails,
			StageChangeEmails:               stageChangeEmails,
			ManagedProjectAssignmentEmails:  managedProjectAssignmentEmails,
			ManagedProjectCommentEmails:     managedProjectCommentEmails,
			ManagedProjectAttachmentEmails:  managedProjectAttachmentEmails,
			ManagedProjectStageChangeEmails: managedProjectStageChangeEmails,
			ManagedProjectTaskUpdateEmails:  managedProjectTaskUpdateEmails,
			ManagedProjectAccessEmails:      managedProjectAccessEmails,
			ManagedProjectSettingsEmails:    managedProjectSettingsEmails,
			PushEnabled:                     pushEnabled,
			InvitePush:                      invitePush,
			AssignmentPush:                  assignmentPush,
			CommentPush:                     commentPush,
			AttachmentPush:                  attachmentPush,
			StageChangePush:                 stageChangePush,
			ManagedProjectAssignmentPush:    managedProjectAssignmentPush,
			ManagedProjectCommentPush:       managedProjectCommentPush,
			ManagedProjectAttachmentPush:    managedProjectAttachmentPush,
			ManagedProjectStageChangePush:   managedProjectStageChangePush,
			ManagedProjectTaskUpdatePush:    managedProjectTaskUpdatePush,
			ManagedProjectAccessPush:        managedProjectAccessPush,
			ManagedProjectSettingsPush:      managedProjectSettingsPush,
			UpdatedAt:                       s.store.Now(),
		}
		if strings.TrimSpace(user.Email) == "" {
			preferences.EmailEnabled = false
		}
		s.store.SetNotificationPreferences(preferences)
	}); err != nil {
		return domain.NotificationPreferences{}, err
	}
	if preferences.UserID == "" {
		return domain.NotificationPreferences{}, ErrUnauthorized
	}
	return preferences, nil
}

func (s *Service) RegisterPushToken(actorID string, input PushTokenRegistrationInput) error {
	token := normalizeExpoPushToken(input.Token)
	if token == "" {
		return ErrBadRequest
	}
	platform := normalizePushPlatform(input.Platform)
	if platform == "" {
		return ErrBadRequest
	}

	var found bool
	if err := s.withWriteStore(func(s *Service) {
		if _, ok := s.store.User(actorID); !ok {
			return
		}
		found = true
		now := s.store.Now()
		s.store.UpsertPushToken(domain.PushToken{
			Token:      token,
			UserID:     actorID,
			Platform:   platform,
			Enabled:    true,
			CreatedAt:  now,
			UpdatedAt:  now,
			LastSeenAt: now,
		})
	}); err != nil {
		return err
	}
	if !found {
		return ErrUnauthorized
	}
	return nil
}

func (s *Service) UnregisterPushToken(actorID string, input PushTokenUnregistrationInput) error {
	token := normalizeExpoPushToken(input.Token)
	if token == "" {
		return ErrBadRequest
	}

	var found bool
	if err := s.withWriteStore(func(s *Service) {
		if _, ok := s.store.User(actorID); !ok {
			return
		}
		found = true
		s.store.DeletePushToken(actorID, token)
	}); err != nil {
		return err
	}
	if !found {
		return ErrUnauthorized
	}
	return nil
}

func normalizeExpoPushToken(token string) string {
	token = strings.TrimSpace(token)
	if len(token) > 512 {
		return ""
	}
	if strings.HasPrefix(token, "ExponentPushToken[") || strings.HasPrefix(token, "ExpoPushToken[") {
		return token
	}
	return ""
}

func normalizePushPlatform(platform string) string {
	switch strings.ToLower(strings.TrimSpace(platform)) {
	case "ios", "android":
		return strings.ToLower(strings.TrimSpace(platform))
	default:
		return ""
	}
}
