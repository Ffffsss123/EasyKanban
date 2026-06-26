package app

import (
	"context"
	"fmt"
	"strings"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/identity"
)

type UsernameBackfillFailure struct {
	UserID string
	Error  string
}

type UsernameBackfillReport struct {
	Scanned  int
	Updated  int
	Skipped  int
	Failed   int
	Failures []UsernameBackfillFailure
}

const usernameBackfillPageSize = 200

func (s *Service) BackfillMissingUsernames(ctx context.Context) (UsernameBackfillReport, error) {
	if s.identityProvider == nil {
		return UsernameBackfillReport{}, ErrUnauthorized
	}

	report := UsernameBackfillReport{
		Failures: make([]UsernameBackfillFailure, 0),
	}

	afterUserID := ""
	for {
		var users []domain.User
		if err := s.withReadStore(func(s *Service) {
			users = s.store.UsersPage(afterUserID, usernameBackfillPageSize)
		}); err != nil {
			return report, err
		}
		if len(users) == 0 {
			break
		}

		for _, localUser := range users {
			afterUserID = localUser.ID
			if err := ctx.Err(); err != nil {
				return report, err
			}

			report.Scanned++
			identityUser, err := s.identityProvider.GetUser(ctx, localUser.ID)
			if err != nil {
				report.recordFailure(localUser.ID, err)
				continue
			}

			updatedUsername := false
			if strings.TrimSpace(identityUser.Username) == "" {
				identityUser, err = s.ensureIdentityUsername(ctx, identityUser)
				if err != nil {
					report.recordFailure(localUser.ID, err)
					continue
				}
				updatedUsername = true
				report.Updated++
			} else {
				report.Skipped++
			}

			if _, err := s.syncIdentityUserProjection(identityUser); err != nil {
				report.recordFailure(localUser.ID, err)
				if updatedUsername {
					report.Updated--
				} else {
					report.Skipped--
				}
				continue
			}
		}
	}

	return report, nil
}

func (report *UsernameBackfillReport) recordFailure(userID string, err error) {
	report.Failed++
	report.Failures = append(report.Failures, UsernameBackfillFailure{
		UserID: strings.TrimSpace(userID),
		Error:  err.Error(),
	})
}

func (s *Service) ensureIdentityUsername(ctx context.Context, user identity.User) (identity.User, error) {
	if strings.TrimSpace(user.Username) != "" {
		return user, nil
	}
	if s.identityProvider == nil {
		return identity.User{}, ErrUnauthorized
	}

	base := s.preferredGeneratedUsernameBase(user)
	candidates := domain.GeneratedUsernameCandidates(base, user.ID, user.Email)
	var lastErr error
	for _, candidate := range candidates {
		updated, err := s.identityProvider.UpdateUserUsername(ctx, user.ID, candidate)
		if err == nil {
			return updated, nil
		}
		lastErr = err
	}
	if lastErr != nil {
		return identity.User{}, lastErr
	}
	return identity.User{}, fmt.Errorf("%w: unable to assign username", ErrConflict)
}

func (s *Service) preferredGeneratedUsernameBase(user identity.User) string {
	var storedUsername string
	_ = s.withReadStore(func(s *Service) {
		existing, ok := s.store.User(user.ID)
		if !ok {
			return
		}
		candidate := strings.TrimSpace(existing.Username)
		if candidate == "" || candidate == strings.TrimSpace(existing.ID) {
			return
		}
		storedUsername = candidate
	})
	if storedUsername != "" {
		return storedUsername
	}
	return strings.TrimSpace(user.Email)
}

func projectedIdentityUsername(repositories RepositorySet, user identity.User) string {
	if username := strings.TrimSpace(user.Username); username != "" {
		return username
	}
	base := strings.TrimSpace(user.Email)
	if existing, ok := repositories.User(user.ID); ok {
		candidate := strings.TrimSpace(existing.Username)
		if candidate != "" && candidate != strings.TrimSpace(existing.ID) {
			base = candidate
		}
	}
	candidates := domain.GeneratedUsernameCandidates(base, user.ID, user.Email)
	for _, candidate := range candidates {
		if strings.TrimSpace(candidate) != "" {
			return candidate
		}
	}
	return strings.TrimSpace(user.ID)
}
