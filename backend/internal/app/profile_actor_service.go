package app

import (
	"context"
	"strings"

	"kompleteflow/backend/internal/domain"
)

func (s *Service) UpdateProfileForActor(ctx context.Context, actor Actor, input UpdateProfileInput) (domain.User, error) {
	if !input.DisplayName.Set {
		return domain.User{}, ErrBadRequest
	}
	if s.identityProvider == nil {
		return domain.User{}, ErrUnauthorized
	}

	var displayName *string
	if input.DisplayName.Value != nil {
		trimmed := strings.TrimSpace(*input.DisplayName.Value)
		if trimmed != "" {
			displayName = &trimmed
		}
	}
	updated, err := s.identityProvider.UpdateUserDisplayName(ctx, actor.User.ID, displayName)
	if err != nil {
		return domain.User{}, err
	}
	return s.syncIdentityUserProjectionWithProjectEvent(updated, "project.member.updated", nil)
}

func (s *Service) UploadAvatarForActor(ctx context.Context, actor Actor, input UploadAvatarInput) (domain.User, error) {
	if strings.TrimSpace(input.FileName) == "" || len(input.Data) == 0 {
		return domain.User{}, ErrBadRequest
	}
	if s.identityProvider == nil {
		return domain.User{}, ErrUnauthorized
	}

	updated, err := s.identityProvider.UpdateUserAvatar(ctx, actor.User.ID, input.FileName, input.Data)
	if err != nil {
		return domain.User{}, err
	}
	return s.syncIdentityUserProjectionWithProjectEvent(updated, "project.member.avatar.updated", nil)
}

func (s *Service) RemoveAvatarForActor(ctx context.Context, actor Actor) (domain.User, error) {
	if s.identityProvider == nil {
		return domain.User{}, ErrUnauthorized
	}

	updated, err := s.identityProvider.DeleteUserAvatar(ctx, actor.User.ID)
	if err != nil {
		return domain.User{}, err
	}
	return s.syncIdentityUserProjectionWithProjectEvent(updated, "project.member.avatar.updated", nil)
}
