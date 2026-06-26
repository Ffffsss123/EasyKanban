package app

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/identity"
)

func (s *Service) AuthenticateCached(ctx context.Context, token string) (Actor, error) {
	principal, err := s.authenticatePrincipal(ctx, token)
	if err != nil {
		return Actor{}, err
	}

	actor, ok, err := s.actorFromStoredPrincipal(principal)
	if err != nil {
		return Actor{}, err
	}
	if ok {
		return actor, nil
	}
	return s.authenticateWithPrincipal(ctx, principal)
}

func (s *Service) authenticatePrincipal(ctx context.Context, token string) (identity.Principal, error) {
	if s.identityProvider == nil {
		return identity.Principal{}, ErrUnauthorized
	}

	principal, err := s.identityProvider.AuthenticateSessionToken(ctx, token)
	if err != nil {
		if errors.Is(err, identity.ErrUnauthorized) {
			return identity.Principal{}, ErrUnauthorized
		}
		return identity.Principal{}, err
	}
	return principal, nil
}

func (s *Service) authenticateWithPrincipal(ctx context.Context, principal identity.Principal) (Actor, error) {
	identityUser, err := s.identityProvider.GetUser(ctx, principal.UserID)
	if err != nil {
		if errors.Is(err, identity.ErrUnauthorized) {
			return Actor{}, ErrUnauthorized
		}
		return Actor{}, err
	}
	if strings.TrimSpace(identityUser.Email) == "" {
		return Actor{}, fmt.Errorf("%w: account email is required", ErrBadRequest)
	}

	userOrganizations, err := s.identityProvider.ListUserOrganizations(ctx, principal.UserID)
	if err != nil {
		return Actor{}, err
	}
	sortOrganizationMemberships(userOrganizations)

	var (
		actor                        Actor
		acceptedProjectInvitationIDs []string
		validationErr                error
	)
	if err := retry(ctx, postgresDeadlockRetryPolicy, func() error {
		actor = Actor{}
		acceptedProjectInvitationIDs = nil
		validationErr = nil

		return s.withWriteRepositories(func(tx *writeScope) {
			now := tx.Now()
			actor.User = s.upsertIdentityUser(tx, identityUser, now)
			if actor.User.ID == "" {
				validationErr = fmt.Errorf("%w: account email is required", ErrBadRequest)
				return
			}

			memberships := make([]domain.CompanyMembership, 0, len(userOrganizations))
			for _, membership := range userOrganizations {
				if membership.UserID == "" || membership.OrganizationID == "" {
					continue
				}
				memberships = append(memberships, s.syncOrganizationMembershipProjectionInStore(tx, membership, now))
			}
			tx.ReplaceUserCompanyMemberships(actor.User.ID, memberships)

			if strings.TrimSpace(principal.ActiveOrganizationID) != "" {
				acceptedProjectInvitationIDs = s.acceptPendingProjectInvitations(tx, principal.ActiveOrganizationID, actor.User.Email, actor.User.ID, now)
			}

			actor.ActiveCompanyID = strings.TrimSpace(principal.ActiveOrganizationID)
			actor.ActiveCompanyRole = companyRoleFromIdentity(principal.ActiveOrganizationRole)
			if actor.ActiveCompanyID != "" && actor.ActiveCompanyRole == "" {
				if membership, ok := tx.CompanyMembership(actor.ActiveCompanyID, actor.User.ID); ok {
					actor.ActiveCompanyRole = membership.Role
				}
			}
		})
	}); err != nil {
		return Actor{}, err
	}
	if validationErr != nil {
		return Actor{}, validationErr
	}
	for _, projectID := range acceptedProjectInvitationIDs {
		s.sendManagedProjectNotification(projectID, "", nil, actor.User.ID, "access", "project.invitation.accepted", actor.User.Email, newNotificationDeliveryExclusions())
	}
	return actor, nil
}

func (s *Service) actorFromStoredPrincipal(principal identity.Principal) (Actor, bool, error) {
	var (
		actor Actor
		ok    bool
	)

	if err := s.withReadStore(func(s *Service) {
		storedUser, found := s.store.User(principal.UserID)
		if !found || strings.TrimSpace(storedUser.Email) == "" {
			return
		}

		actor.User = storedUser
		actor.ActiveCompanyID = strings.TrimSpace(principal.ActiveOrganizationID)
		actor.ActiveCompanyRole = companyRoleFromIdentity(principal.ActiveOrganizationRole)

		if actor.ActiveCompanyID != "" {
			membership, found := s.store.CompanyMembership(
				actor.ActiveCompanyID,
				storedUser.ID,
			)
			if !found {
				return
			}
			if actor.ActiveCompanyRole == "" {
				actor.ActiveCompanyRole = membership.Role
			} else if actor.ActiveCompanyRole != membership.Role {
				return
			}
			if actor.ActiveCompanyRole == "" {
				return
			}
		} else if actor.ActiveCompanyRole != "" {
			return
		}

		ok = true
	}); err != nil {
		return Actor{}, false, err
	}

	return actor, ok, nil
}
