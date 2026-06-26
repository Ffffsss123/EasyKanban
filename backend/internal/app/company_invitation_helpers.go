package app

import (
	"net/mail"
	"strings"
	"time"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/ws"
)

func normalizeInviteEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func normalizeBulkInviteEmails(emails []string) ([]string, []string, int) {
	unique := make([]string, 0, len(emails))
	invalid := make([]string, 0)
	seen := map[string]struct{}{}
	for _, candidate := range emails {
		normalized := normalizeInviteEmail(candidate)
		if normalized == "" {
			continue
		}
		if _, ok := seen[normalized]; ok {
			continue
		}
		seen[normalized] = struct{}{}
		if _, err := mail.ParseAddress(normalized); err != nil {
			invalid = append(invalid, normalized)
			continue
		}
		unique = append(unique, normalized)
	}
	return unique, invalid, len(seen)
}

func (s *Service) acceptPendingProjectInvitationsLocked(companyID, email, userID string, now time.Time) []string {
	return s.acceptPendingProjectInvitations(&writeScope{RepositorySet: s.store}, companyID, email, userID, now)
}

func (s *Service) acceptPendingProjectInvitations(tx *writeScope, companyID, email, userID string, now time.Time) []string {
	acceptedProjectIDs := make([]string, 0)
	invitations := tx.PendingProjectInvitationsByCompanyEmail(companyID, email)
	for _, invitation := range invitations {
		if invitation.Status != "pending" {
			continue
		}
		createdAt := now
		if existing, ok := tx.ProjectMembership(invitation.ProjectID, userID); ok {
			createdAt = existing.CreatedAt
		}
		tx.SetProjectMembership(domain.ProjectMembership{
			ProjectID:  invitation.ProjectID,
			UserID:     userID,
			Role:       invitation.Role,
			CreatedAt:  createdAt,
			UpdatedAt:  now,
			InvitedBy:  invitation.InvitedBy,
			InvitedVia: "project_invitation",
		})
		tx.MarkPendingProjectInvitationAccepted(invitation.ID, userID, now)
		addActivity(tx, invitation.ProjectID, "", userID, "project.invitation.accepted", map[string]any{
			"email": email,
			"role":  invitation.Role,
		})
		tx.Emit(ws.Event{
			Type:      "project.invitation.accepted",
			ProjectID: invitation.ProjectID,
			Payload: map[string]any{
				"email":   email,
				"role":    invitation.Role,
				"user_id": userID,
			},
		})
		acceptedProjectIDs = append(acceptedProjectIDs, invitation.ProjectID)
	}
	return acceptedProjectIDs
}
