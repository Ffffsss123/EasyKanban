package app

import "strings"

func (s *Service) BootstrapSessionForActor(actor Actor) (SessionBootstrap, error) {
	companies, err := s.ListCompanies(actor.User.ID)
	if err != nil {
		return SessionBootstrap{}, err
	}
	preferences, err := s.NotificationPreferences(actor.User.ID)
	if err != nil {
		return SessionBootstrap{}, err
	}

	bootstrap := SessionBootstrap{
		User:              actor.User,
		Companies:         companies,
		NotificationPrefs: preferences,
	}

	activeCompanyID := strings.TrimSpace(actor.ActiveCompanyID)
	if activeCompanyID == "" {
		return bootstrap, nil
	}

	projects, err := s.ListProjectsForActor(actor, activeCompanyID, false)
	if err != nil {
		return SessionBootstrap{}, err
	}

	report, err := s.CompanyReportForActor(actor, activeCompanyID)
	if err != nil {
		return SessionBootstrap{}, err
	}

	bootstrap.ActiveCompanyID = &activeCompanyID
	bootstrap.ActiveCompanyOverview = &CompanyOverview{
		Projects: projects,
		Reports:  report.ProjectReports,
	}

	return bootstrap, nil
}
