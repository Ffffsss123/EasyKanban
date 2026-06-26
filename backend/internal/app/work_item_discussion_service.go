package app

import (
	"context"
	"errors"
	"strings"

	"kompleteflow/backend/internal/blob"
	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/ws"
)

func (s *Service) UploadAttachment(actorID, projectID, itemID string, input UploadAttachmentInput) (domain.AttachmentView, error) {
	project, _, err := s.requireProjectAccess(actorID, projectID)
	if err != nil {
		return domain.AttachmentView{}, err
	}
	if strings.TrimSpace(s.attachmentBucket) == "" || strings.TrimSpace(s.attachmentPublicBaseURL) == "" {
		return domain.AttachmentView{}, ErrUnavailable
	}

	fileName := strings.TrimSpace(input.FileName)
	if fileName == "" || len(input.Data) == 0 {
		return domain.AttachmentView{}, ErrBadRequest
	}
	source, ok := domain.NormalizeAttachmentSource(input.Source)
	if !ok {
		return domain.AttachmentView{}, ErrBadRequest
	}
	contentType := fallbackString(strings.TrimSpace(input.ContentType), "application/octet-stream")

	var (
		attachment domain.Attachment
		found      bool
	)
	if err := s.withWriteStore(func(s *Service) {
		if _, ok := s.store.Item(projectID, itemID); !ok {
			return
		}
		found = true
		attachmentID := s.store.NewID("att")
		storagePath := domain.AttachmentStoragePath(project.CompanyID, projectID, itemID, attachmentID, fileName)
		attachment = domain.Attachment{
			ID:            attachmentID,
			ProjectID:     projectID,
			WorkItemID:    itemID,
			FileName:      fileName,
			ContentType:   contentType,
			SizeBytes:     nonZeroSize(input.SizeBytes, int64(len(input.Data))),
			Source:        source,
			StorageBucket: s.attachmentBucket,
			StoragePath:   storagePath,
			PublicURL:     s.attachmentPublicURL(storagePath),
			UploadedBy:    actorID,
			CreatedAt:     s.store.Now(),
		}
	}); err != nil {
		return domain.AttachmentView{}, err
	}
	if !found {
		return domain.AttachmentView{}, ErrNotFound
	}

	if err := s.blobStorage.Upload(context.Background(), blob.UploadInput{
		Bucket:      attachment.StorageBucket,
		ObjectPath:  attachment.StoragePath,
		ContentType: attachment.ContentType,
		Data:        input.Data,
	}); err != nil {
		if errors.Is(err, blob.ErrUnavailable) {
			return domain.AttachmentView{}, ErrUnavailable
		}
		return domain.AttachmentView{}, err
	}

	if err := s.withWriteStore(func(s *Service) {
		s.store.AddAttachment(attachment)
		s.addActivityLocked(projectID, itemID, actorID, "attachment.uploaded", map[string]any{
			"attachment_id": attachment.ID,
			"file_name":     attachment.FileName,
			"source":        attachment.Source,
		})
		s.publishEvent(ws.Event{Type: "attachment.uploaded", ProjectID: projectID, Payload: s.attachmentViewLocked(attachment)})
	}); err != nil {
		return domain.AttachmentView{}, err
	}

	view := s.attachmentView(attachment)
	s.sendWorkItemNotification(projectID, itemID, actorID, "attachment", attachment.FileName)
	return view, nil
}

func (s *Service) DeleteAttachment(actorID, projectID, itemID, attachmentID string) error {
	access, err := s.requireProjectAccessContext(actorID, projectID)
	if err != nil {
		return err
	}
	return s.deleteAttachmentWithAccess(actorID, access, itemID, attachmentID)
}

func (s *Service) deleteAttachmentWithAccess(actorID string, access projectAccessContext, itemID, attachmentID string) error {
	var (
		attachment domain.Attachment
		found      bool
		itemFound  bool
	)
	if err := s.withReadStore(func(s *Service) {
		if _, ok := s.store.Item(access.Project.ID, itemID); !ok {
			return
		}
		itemFound = true
		attachment, found = domain.AttachmentForWorkItem(
			s.store.Attachments(access.Project.ID),
			itemID,
			attachmentID,
		)
	}); err != nil {
		return err
	}
	if !itemFound || !found {
		return ErrNotFound
	}
	if !domain.AttachmentIsDirect(attachment) {
		return ErrForbidden
	}
	if !access.CanAdministerProject() && attachment.UploadedBy != actorID {
		return ErrForbidden
	}
	if err := s.deleteAttachmentBlobs([]domain.Attachment{attachment}); err != nil {
		return err
	}

	deleted := false
	if err := s.withWriteStore(func(s *Service) {
		if !s.store.DeleteAttachment(access.Project.ID, itemID, attachmentID) {
			return
		}
		deleted = true
		s.addActivityLocked(access.Project.ID, itemID, actorID, "attachment.deleted", map[string]any{
			"attachment_id": attachment.ID,
			"file_name":     attachment.FileName,
		})
		s.publishEvent(ws.Event{Type: "attachment.deleted", ProjectID: access.Project.ID, Payload: s.attachmentViewLocked(attachment)})
	}); err != nil {
		return err
	}
	if !deleted {
		return ErrNotFound
	}
	s.sendManagedProjectNotification(access.Project.ID, itemID, nil, actorID, "attachment", "attachment.deleted", attachment.FileName, newNotificationDeliveryExclusions())
	return nil
}

func (s *Service) AddComment(actorID, projectID, itemID string, input CommentInput) (domain.Comment, error) {
	if _, _, err := s.requireProjectAccess(actorID, projectID); err != nil {
		return domain.Comment{}, err
	}
	if strings.TrimSpace(input.Body) == "" {
		return domain.Comment{}, ErrBadRequest
	}

	var (
		comment domain.Comment
		found   bool
	)
	if err := s.withWriteStore(func(s *Service) {
		if _, ok := s.store.Item(projectID, itemID); !ok {
			return
		}
		found = true
		comment = domain.Comment{
			ID:         s.store.NewID("cmt"),
			ProjectID:  projectID,
			WorkItemID: itemID,
			AuthorID:   actorID,
			Body:       strings.TrimSpace(input.Body),
			CreatedAt:  s.store.Now(),
		}
		s.store.AddComment(comment)
		s.addActivityLocked(projectID, itemID, actorID, "comment.created", map[string]any{
			"comment_id": comment.ID,
		})
		s.publishEvent(ws.Event{Type: "comment.created", ProjectID: projectID, Payload: comment})
	}); err != nil {
		return domain.Comment{}, err
	}
	if !found {
		return domain.Comment{}, ErrNotFound
	}
	if comment.ID == "" {
		return domain.Comment{}, ErrBadRequest
	}
	s.sendWorkItemNotification(projectID, itemID, actorID, "comment", comment.Body)
	return comment, nil
}
