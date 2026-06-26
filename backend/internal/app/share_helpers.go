package app

import (
	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/token"
)

func (s *Service) createShare(actorID, projectID, targetID string, targetType domain.ShareTargetType, input ShareInput) (domain.ShareGrant, error) {
	var grant domain.ShareGrant
	if err := s.withWriteStore(func(s *Service) {
		now := s.store.Now()
		expiresAt, ok := domain.NormalizeShareExpiry(now, input.Expiry)
		if !ok {
			return
		}
		token, err := token.NewPrefixed("shr")
		if err != nil {
			return
		}
		grant = domain.ShareGrant{
			ID:                 s.store.NewID("shr"),
			Token:              token,
			TargetType:         targetType,
			TargetID:           targetID,
			ProjectID:          projectID,
			IncludeDescription: input.IncludeDescription,
			ExpiresAt:          expiresAt,
			CreatedBy:          actorID,
			CreatedAt:          now,
		}
		s.store.AddShare(grant)
		s.addActivityLocked(projectID, "", actorID, "share.created", map[string]any{
			"target_type":         targetType,
			"target_id":           targetID,
			"include_description": input.IncludeDescription,
			"expiry":              domain.ShareExpiryLabel(expiresAt),
		})
	}); err != nil {
		return domain.ShareGrant{}, err
	}
	if grant.ID == "" {
		return domain.ShareGrant{}, ErrBadRequest
	}
	s.publishProjectEvent(projectID, "share.created", map[string]any{
		"share_id":            grant.ID,
		"target_type":         targetType,
		"target_id":           targetID,
		"include_description": input.IncludeDescription,
	})
	s.sendManagedProjectNotification(projectID, "", nil, actorID, "access", "share.created", string(targetType), newNotificationDeliveryExclusions())
	return grant, nil
}
