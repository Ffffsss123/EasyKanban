package app

import (
	"strings"

	"kompleteflow/backend/internal/domain"
)

func companyRoleFromIdentity(role string) domain.CompanyRole {
	switch strings.TrimSpace(role) {
	case "org:admin":
		return domain.CompanyRoleAdmin
	case "org:member":
		return domain.CompanyRoleUser
	default:
		return ""
	}
}

func identityRoleFromCompany(role domain.CompanyRole) string {
	switch role {
	case domain.CompanyRoleAdmin:
		return "org:admin"
	default:
		return "org:member"
	}
}
