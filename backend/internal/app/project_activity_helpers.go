package app

import "kompleteflow/backend/internal/domain"

func (s *Service) addActivityLocked(projectID, workItemID, actorID, kind string, payload map[string]any) {
	addActivity(s.store, projectID, workItemID, actorID, kind, payload)
}

func addActivity(repositories RepositorySet, projectID, workItemID, actorID, kind string, payload map[string]any) {
	event := domain.ActivityEvent{
		ID:        repositories.NewID("evt"),
		ActorID:   actorID,
		Kind:      kind,
		Payload:   payload,
		CreatedAt: repositories.Now(),
	}
	if project, ok := repositories.Project(projectID); ok {
		event.Scope = "project"
		event.CompanyID = project.CompanyID
		event.ProjectID = project.ID
	} else {
		event.Scope = "company"
		event.CompanyID = projectID
	}
	if workItemID != "" {
		event.WorkItemID = &workItemID
	}
	repositories.AddActivity(event)
}
