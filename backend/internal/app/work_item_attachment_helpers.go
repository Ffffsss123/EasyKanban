package app

import (
	"strings"

	"kompleteflow/backend/internal/domain"
)

func (s *Service) attachmentViewsLocked(attachments []domain.Attachment) []domain.AttachmentView {
	result := make([]domain.AttachmentView, len(attachments))
	for index, attachment := range attachments {
		result[index] = s.attachmentViewLocked(attachment)
	}
	return result
}

func (s *Service) attachmentView(attachment domain.Attachment) domain.AttachmentView {
	return s.attachmentViewLocked(attachment)
}

func (s *Service) attachmentViewLocked(attachment domain.Attachment) domain.AttachmentView {
	view := domain.AttachmentView{
		ID:          attachment.ID,
		ProjectID:   attachment.ProjectID,
		WorkItemID:  attachment.WorkItemID,
		FileName:    attachment.FileName,
		ContentType: attachment.ContentType,
		SizeBytes:   attachment.SizeBytes,
		Source:      fallbackString(strings.TrimSpace(attachment.Source), domain.AttachmentSourceDirect),
		UploadedBy:  attachment.UploadedBy,
		CreatedAt:   attachment.CreatedAt,
	}
	if strings.TrimSpace(attachment.PublicURL) != "" {
		downloadURL := attachment.PublicURL
		view.DownloadURL = &downloadURL
	}
	return view
}

func (s *Service) attachmentPublicURL(storagePath string) string {
	if s.attachmentPublicBaseURL == "" {
		return ""
	}
	return s.attachmentPublicBaseURL + "/" + strings.TrimLeft(storagePath, "/")
}

func normalizePublicBaseURL(value string) string {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return ""
	}
	if !strings.Contains(trimmed, "://") {
		trimmed = "https://" + trimmed
	}
	return strings.TrimRight(trimmed, "/")
}
