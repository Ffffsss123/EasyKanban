package app

import "kompleteflow/backend/internal/domain"

func (s *Service) CreateProjectShareForActor(actor Actor, projectID string, input ShareInput) (domain.ShareGrant, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return domain.ShareGrant{}, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return domain.ShareGrant{}, err
	}
	return s.CreateProjectShare(actor.User.ID, projectID, input)
}

func (s *Service) ProjectSharesForActor(actor Actor, companyID string) ([]domain.ProjectShareListItem, error) {
	if err := s.requireActiveCompany(actor, companyID); err != nil {
		return nil, err
	}
	return s.ProjectShares(actor.User.ID, companyID)
}

func (s *Service) RevokeProjectShareForActor(actor Actor, companyID, shareID string) error {
	if err := s.requireActiveCompany(actor, companyID); err != nil {
		return err
	}
	return s.RevokeProjectShare(actor.User.ID, companyID, shareID)
}

func (s *Service) SendDigestDeliveryForActor(actor Actor, input DigestDeliveryInput) (domain.DigestDelivery, error) {
	if err := s.requireActorCompanyRole(actor, input.CompanyID, domain.CompanyRoleAdmin); err != nil {
		return domain.DigestDelivery{}, err
	}
	return s.SendDigestDelivery(actor.User.ID, input)
}

func (s *Service) CompanyReportForActor(actor Actor, companyID string) (domain.CompanyReport, error) {
	if err := s.requireActiveCompany(actor, companyID); err != nil {
		return domain.CompanyReport{}, err
	}
	return s.CompanyReport(actor.User.ID, companyID)
}

func (s *Service) CompanyAuditForActor(actor Actor, companyID string) (domain.CompanyAudit, error) {
	if err := s.requireActorCompanyRole(actor, companyID, domain.CompanyRoleAdmin); err != nil {
		return domain.CompanyAudit{}, err
	}
	return s.CompanyAudit(actor.User.ID, companyID)
}

func (s *Service) CompanyOperationsForActor(actor Actor, companyID string) (domain.CompanyOperations, error) {
	if err := s.requireActorCompanyRole(actor, companyID, domain.CompanyRoleAdmin); err != nil {
		return domain.CompanyOperations{}, err
	}
	return s.CompanyOperations(actor.User.ID, companyID)
}
