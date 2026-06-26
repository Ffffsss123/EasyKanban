package identity

import (
	"encoding/json"
	"strings"
	"time"

	"github.com/clerk/clerk-sdk-go/v2"
)

func userFromClerk(resource *clerk.User) User {
	if resource == nil {
		return User{}
	}
	email := clerkPrimaryEmail(resource)
	displayName := clerkDisplayName(resource)
	return User{
		ID:          resource.ID,
		Email:       email,
		Username:    pointerValue(resource.Username),
		DisplayName: displayName,
		ImageURL:    pointerValue(resource.ImageURL),
	}
}

func organizationFromClerk(resource *clerk.Organization) Organization {
	if resource == nil {
		return Organization{}
	}
	return Organization{
		ID:   resource.ID,
		Name: strings.TrimSpace(resource.Name),
		Slug: strings.TrimSpace(resource.Slug),
	}
}

func organizationInvitationFromClerk(resource *clerk.OrganizationInvitation) OrganizationInvitation {
	if resource == nil {
		return OrganizationInvitation{}
	}
	var expiresAt *time.Time
	if resource.ExpiresAt != nil {
		ts := time.UnixMilli(*resource.ExpiresAt).UTC()
		expiresAt = &ts
	}
	return OrganizationInvitation{
		ID:             resource.ID,
		OrganizationID: resource.OrganizationID,
		EmailAddress:   normalizeRequiredEmail(resource.EmailAddress),
		Role:           strings.TrimSpace(resource.Role),
		Status:         strings.TrimSpace(resource.Status),
		URL:            strings.TrimSpace(resource.URL),
		ExpiresAt:      expiresAt,
	}
}

func organizationMembershipsFromClerk(resources []*clerk.OrganizationMembership, fallbackUserID string) []OrganizationMembership {
	result := make([]OrganizationMembership, 0, len(resources))
	for _, resource := range resources {
		if resource == nil || resource.Organization == nil {
			continue
		}
		membership := OrganizationMembership{
			OrganizationID:   resource.Organization.ID,
			OrganizationName: strings.TrimSpace(resource.Organization.Name),
			OrganizationSlug: strings.TrimSpace(resource.Organization.Slug),
			Role:             strings.TrimSpace(resource.Role),
			UserID:           strings.TrimSpace(fallbackUserID),
		}
		if userData := resource.PublicUserData; userData != nil {
			if userID := strings.TrimSpace(userData.UserID); userID != "" {
				membership.UserID = userID
			}
			membership.Email = normalizeRequiredEmail(userData.Identifier)
			membership.Username = normalizeUsername(pointerValue(userData.Username), membership.UserID, userData.Identifier)
			membership.DisplayName = joinName(pointerValue(userData.FirstName), pointerValue(userData.LastName))
			membership.ImageURL = pointerValue(userData.ImageURL)
		}
		if membership.UserID == "" {
			continue
		}
		result = append(result, membership)
	}
	return result
}

func clerkPrimaryEmail(resource *clerk.User) string {
	if resource == nil {
		return ""
	}
	if resource.PrimaryEmailAddressID != nil {
		for _, candidate := range resource.EmailAddresses {
			if candidate != nil && candidate.ID == *resource.PrimaryEmailAddressID {
				return normalizeRequiredEmail(candidate.EmailAddress)
			}
		}
	}
	for _, candidate := range resource.EmailAddresses {
		if candidate != nil && strings.TrimSpace(candidate.EmailAddress) != "" {
			return normalizeRequiredEmail(candidate.EmailAddress)
		}
	}
	return ""
}

func clerkDisplayName(resource *clerk.User) string {
	if resource == nil {
		return ""
	}
	if value := displayNameFromMetadata(resource.UnsafeMetadata); value != "" {
		return value
	}
	return joinName(pointerValue(resource.FirstName), pointerValue(resource.LastName))
}

func displayNameFromMetadata(raw json.RawMessage) string {
	metadata := parseMetadata(raw)
	value, _ := metadata["display_name"].(string)
	return strings.TrimSpace(value)
}
