package app

import "kompleteflow/backend/internal/domain"

func (s *Service) companyAdminCountLocked(companyID string) int {
	count := 0
	for _, membership := range s.store.CompanyMembers(companyID) {
		if membership.Role == domain.CompanyRoleAdmin {
			count++
		}
	}
	return count
}
