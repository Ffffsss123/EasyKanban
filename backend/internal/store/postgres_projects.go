package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/store/sqlcdb"
)

func (s *PostgresStore) CreateProject(project domain.Project) {
	s.mustSQLC(s.queries().CreateProject(context.Background(), sqlcdb.CreateProjectParams{
		ID:          project.ID,
		CompanyID:   project.CompanyID,
		Name:        project.Name,
		KeyPrefix:   project.KeyPrefix,
		Description: project.Description,
		ArchivedAt:  toNullablePGTimestamptz(project.ArchivedAt),
		CreatedAt:   toPGTimestamptz(project.CreatedAt),
		UpdatedAt:   toPGTimestamptz(project.UpdatedAt),
	}))
}

func (s *PostgresStore) Project(id string) (domain.Project, bool) {
	project, err := s.queries().GetProject(context.Background(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Project{}, false
	}
	s.mustSQLC(err)
	return domainProjectFromSQLC(project), true
}

func (s *PostgresStore) ProjectByCompanyKeyPrefix(companyID, keyPrefix string) (domain.Project, bool) {
	row := s.runner().QueryRow(
		context.Background(),
		`select id, company_id, name, key_prefix, description, item_sequence, archived_at, created_at, updated_at
		from projects
		where company_id = $1 and key_prefix = $2`,
		companyID,
		keyPrefix,
	)
	var project domain.Project
	var itemSequence int32
	var archivedAt pgtype.Timestamptz
	if !s.tryScanRow(
		row,
		&project.ID,
		&project.CompanyID,
		&project.Name,
		&project.KeyPrefix,
		&project.Description,
		&itemSequence,
		&archivedAt,
		&project.CreatedAt,
		&project.UpdatedAt,
	) {
		return domain.Project{}, false
	}
	project.ArchivedAt = timePointerFromPGTimestamptz(archivedAt)
	return project, true
}

func (s *PostgresStore) ProjectsByIDs(ids []string) map[string]domain.Project {
	projects := make(map[string]domain.Project, len(ids))
	uniqueIDs := uniqueStrings(ids)
	if len(uniqueIDs) == 0 {
		return projects
	}

	rows, err := s.queries().ListProjectsByIDs(context.Background(), uniqueIDs)
	s.mustSQLC(err)
	for _, row := range rows {
		project := domainProjectFromSQLC(row)
		projects[project.ID] = project
	}
	return projects
}

func (s *PostgresStore) ProjectsByCompany(companyID string) []domain.Project {
	rows, err := s.queries().ListProjectsByCompany(context.Background(), companyID)
	s.mustSQLC(err)
	projects := make([]domain.Project, 0, len(rows))
	for _, row := range rows {
		projects = append(projects, domainProjectFromSQLC(row))
	}
	return projects
}

func (s *PostgresStore) ArchivedProjectsByCompany(companyID string) []domain.Project {
	rows, err := s.queries().ListArchivedProjectsByCompany(context.Background(), companyID)
	s.mustSQLC(err)
	projects := make([]domain.Project, 0, len(rows))
	for _, row := range rows {
		projects = append(projects, domainProjectFromSQLC(row))
	}
	return projects
}

func (s *PostgresStore) ProjectsByCompanyForUser(companyID, userID string) []domain.Project {
	rows := s.mustQuery(
		`select p.id, p.company_id, p.name, p.key_prefix, p.description, p.archived_at, p.created_at, p.updated_at
		from projects p
		inner join project_memberships pm on pm.project_id = p.id
		where p.company_id = $1 and pm.user_id = $2
			and p.archived_at is null
		order by p.created_at asc, p.id asc`,
		companyID,
		userID,
	)
	defer rows.Close()

	projects := make([]domain.Project, 0)
	for rows.Next() {
		var project domain.Project
		var archivedAt pgtype.Timestamptz
		s.mustScanRow(
			rows,
			&project.ID,
			&project.CompanyID,
			&project.Name,
			&project.KeyPrefix,
			&project.Description,
			&archivedAt,
			&project.CreatedAt,
			&project.UpdatedAt,
		)
		project.ArchivedAt = timePointerFromPGTimestamptz(archivedAt)
		projects = append(projects, project)
	}
	s.mustRows(rows)
	return projects
}

func (s *PostgresStore) ArchivedProjectsByCompanyForUser(companyID, userID string) []domain.Project {
	rows := s.mustQuery(
		`select p.id, p.company_id, p.name, p.key_prefix, p.description, p.archived_at, p.created_at, p.updated_at
		from projects p
		inner join project_memberships pm on pm.project_id = p.id
		where p.company_id = $1 and pm.user_id = $2
			and p.archived_at is not null
		order by p.archived_at desc, p.created_at asc, p.id asc`,
		companyID,
		userID,
	)
	defer rows.Close()

	projects := make([]domain.Project, 0)
	for rows.Next() {
		var project domain.Project
		var archivedAt pgtype.Timestamptz
		s.mustScanRow(
			rows,
			&project.ID,
			&project.CompanyID,
			&project.Name,
			&project.KeyPrefix,
			&project.Description,
			&archivedAt,
			&project.CreatedAt,
			&project.UpdatedAt,
		)
		project.ArchivedAt = timePointerFromPGTimestamptz(archivedAt)
		projects = append(projects, project)
	}
	s.mustRows(rows)
	return projects
}

func (s *PostgresStore) UpdateProjectName(projectID, name string, updatedAt time.Time) (domain.Project, bool) {
	project, err := s.queries().UpdateProjectName(context.Background(), sqlcdb.UpdateProjectNameParams{
		ID:        projectID,
		Name:      name,
		UpdatedAt: toPGTimestamptz(updatedAt),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Project{}, false
	}
	s.mustSQLC(err)
	return domainProjectFromSQLC(project), true
}

func (s *PostgresStore) SetProjectArchivedAt(projectID string, archivedAt *time.Time, updatedAt time.Time) (domain.Project, bool) {
	project, err := s.queries().SetProjectArchivedAt(context.Background(), sqlcdb.SetProjectArchivedAtParams{
		ID:         projectID,
		ArchivedAt: toNullablePGTimestamptz(archivedAt),
		UpdatedAt:  toPGTimestamptz(updatedAt),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Project{}, false
	}
	s.mustSQLC(err)
	return domainProjectFromSQLC(project), true
}

func (s *PostgresStore) DeleteProject(projectID string) bool {
	rows, err := s.queries().DeleteProject(context.Background(), projectID)
	s.mustSQLC(err)
	return rows > 0
}

func (s *PostgresStore) ProjectIDsForUserPage(userID, afterProjectID string, limit int) []string {
	limit = normalizeStorePageLimit(limit)
	if limit == 0 {
		return nil
	}

	rows := s.mustQuery(
		`select project_id
		from project_memberships
		where user_id = $1
			and project_id > $2
		order by project_id asc
		limit $3`,
		userID,
		afterProjectID,
		limit,
	)
	defer rows.Close()

	projectIDs := make([]string, 0)
	for rows.Next() {
		var projectID string
		s.mustScanRow(rows, &projectID)
		projectIDs = append(projectIDs, projectID)
	}
	s.mustRows(rows)
	return projectIDs
}

func (s *PostgresStore) SetProjectMembership(membership domain.ProjectMembership) {
	s.mustSQLC(s.queries().UpsertProjectMembership(context.Background(), sqlcdb.UpsertProjectMembershipParams{
		ProjectID:  membership.ProjectID,
		UserID:     membership.UserID,
		Role:       string(membership.Role),
		CreatedAt:  toPGTimestamptz(membership.CreatedAt),
		UpdatedAt:  toPGTimestamptz(membership.UpdatedAt),
		InvitedBy:  membership.InvitedBy,
		InvitedVia: membership.InvitedVia,
	}))
}

func (s *PostgresStore) DeleteProjectMembership(projectID, userID string) {
	s.mustSQLC(s.queries().DeleteProjectMembership(context.Background(), sqlcdb.DeleteProjectMembershipParams{
		ProjectID: projectID,
		UserID:    userID,
	}))
}

func (s *PostgresStore) ProjectMembership(projectID, userID string) (domain.ProjectMembership, bool) {
	membership, err := s.queries().GetProjectMembership(context.Background(), sqlcdb.GetProjectMembershipParams{
		ProjectID: projectID,
		UserID:    userID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ProjectMembership{}, false
	}
	s.mustSQLC(err)
	return domainProjectMembershipFromSQLC(membership), true
}

func (s *PostgresStore) ProjectMembers(projectID string) []domain.ProjectMembership {
	memberships, err := s.queries().ListProjectMembers(context.Background(), projectID)
	s.mustSQLC(err)
	result := make([]domain.ProjectMembership, 0, len(memberships))
	for _, membership := range memberships {
		result = append(result, domainProjectMembershipFromSQLC(membership))
	}
	return result
}

func (s *PostgresStore) UpsertPendingProjectInvitation(invitation domain.PendingProjectInvitation) {
	s.mustExec(
		`insert into pending_project_invitations (
			id, company_id, project_id, email, role, invited_by, organization_invitation_id,
			status, created_at, updated_at, accepted_at, accepted_user_id
		) values (
			$1, $2, $3, $4, $5, $6, $7,
			$8, $9, $10, $11, $12
		)
		on conflict (project_id, email)
		do update set
			role = excluded.role,
			invited_by = excluded.invited_by,
			organization_invitation_id = excluded.organization_invitation_id,
			status = excluded.status,
			updated_at = excluded.updated_at,
			accepted_at = excluded.accepted_at,
			accepted_user_id = excluded.accepted_user_id`,
		invitation.ID,
		invitation.CompanyID,
		invitation.ProjectID,
		invitation.Email,
		string(invitation.Role),
		invitation.InvitedBy,
		invitation.OrganizationInvitationID,
		invitation.Status,
		invitation.CreatedAt,
		invitation.UpdatedAt,
		invitation.AcceptedAt,
		invitation.AcceptedUserID,
	)
}

func (s *PostgresStore) PendingProjectInvitationsByCompanyEmail(companyID, email string) []domain.PendingProjectInvitation {
	rows := s.mustQuery(
		`select id, company_id, project_id, email, role, invited_by, organization_invitation_id,
			status, created_at, updated_at, accepted_at, accepted_user_id
		from pending_project_invitations
		where company_id = $1 and lower(email) = lower($2) and status = 'pending'
		order by created_at asc`,
		companyID,
		email,
	)
	defer rows.Close()

	var invitations []domain.PendingProjectInvitation
	for rows.Next() {
		var invitation domain.PendingProjectInvitation
		var role string
		s.mustScanRow(
			rows,
			&invitation.ID,
			&invitation.CompanyID,
			&invitation.ProjectID,
			&invitation.Email,
			&role,
			&invitation.InvitedBy,
			&invitation.OrganizationInvitationID,
			&invitation.Status,
			&invitation.CreatedAt,
			&invitation.UpdatedAt,
			&invitation.AcceptedAt,
			&invitation.AcceptedUserID,
		)
		invitation.Role = domain.ProjectRole(role)
		invitations = append(invitations, invitation)
	}
	s.mustRows(rows)
	return invitations
}

func (s *PostgresStore) MarkPendingProjectInvitationAccepted(invitationID, acceptedUserID string, acceptedAt time.Time) {
	s.mustExec(
		`update pending_project_invitations
		set status = 'accepted',
			accepted_at = $2,
			accepted_user_id = $3,
			updated_at = $2
		where id = $1`,
		invitationID,
		acceptedAt,
		acceptedUserID,
	)
}

func (s *PostgresStore) SetStages(projectID string, stages []domain.Stage) {
	s.mustSQLC(s.queries().DeleteStagesByProject(context.Background(), projectID))
	for _, stage := range stages {
		var wipLimit *int32
		if stage.WIPLimit != nil {
			value := int32(*stage.WIPLimit)
			wipLimit = &value
		}
		s.mustSQLC(s.queries().CreateStage(context.Background(), sqlcdb.CreateStageParams{
			ID:         stage.ID,
			ProjectID:  stage.ProjectID,
			Name:       stage.Name,
			StageOrder: int32(stage.Order),
			Category:   string(stage.Category),
			WipLimit:   wipLimit,
			CreatedAt:  toPGTimestamptz(stage.CreatedAt),
			UpdatedAt:  toPGTimestamptz(stage.UpdatedAt),
		}))
	}
}

func (s *PostgresStore) Stages(projectID string) []domain.Stage {
	rows, err := s.queries().ListStagesByProject(context.Background(), projectID)
	s.mustSQLC(err)
	stages := make([]domain.Stage, 0, len(rows))
	for _, row := range rows {
		stages = append(stages, domainStageFromSQLC(row))
	}
	return stages
}

func (s *PostgresStore) Stage(projectID, stageID string) (domain.Stage, bool) {
	stage, err := s.queries().GetStage(context.Background(), sqlcdb.GetStageParams{
		ProjectID: projectID,
		ID:        stageID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Stage{}, false
	}
	s.mustSQLC(err)
	return domainStageFromSQLC(stage), true
}

func (s *PostgresStore) StagesByProjectIDs(projectIDs []string) map[string][]domain.Stage {
	result := make(map[string][]domain.Stage, len(projectIDs))
	ids := uniqueStrings(projectIDs)
	if len(ids) == 0 {
		return result
	}

	rows, err := s.queries().ListStagesByProjectIDs(context.Background(), ids)
	s.mustSQLC(err)
	for _, row := range rows {
		stage := domainStageFromSQLC(row)
		result[stage.ProjectID] = append(result[stage.ProjectID], stage)
	}
	return result
}

func domainProjectFromSQLC(project sqlcdb.Project) domain.Project {
	return domain.Project{
		ID:          project.ID,
		CompanyID:   project.CompanyID,
		Name:        project.Name,
		KeyPrefix:   project.KeyPrefix,
		Description: project.Description,
		ArchivedAt:  timePointerFromPGTimestamptz(project.ArchivedAt),
		CreatedAt:   project.CreatedAt.Time,
		UpdatedAt:   project.UpdatedAt.Time,
	}
}

func domainProjectMembershipFromSQLC(membership sqlcdb.ProjectMembership) domain.ProjectMembership {
	return domain.ProjectMembership{
		ProjectID:  membership.ProjectID,
		UserID:     membership.UserID,
		Role:       domain.ProjectRole(membership.Role),
		CreatedAt:  membership.CreatedAt.Time,
		UpdatedAt:  membership.UpdatedAt.Time,
		InvitedBy:  membership.InvitedBy,
		InvitedVia: membership.InvitedVia,
	}
}

func domainStageFromSQLC(stage sqlcdb.Stage) domain.Stage {
	var wipLimit *int
	if stage.WipLimit != nil {
		value := int(*stage.WipLimit)
		wipLimit = &value
	}
	return domain.Stage{
		ID:        stage.ID,
		ProjectID: stage.ProjectID,
		Name:      stage.Name,
		Order:     int(stage.StageOrder),
		Category:  domain.StageCategory(stage.Category),
		WIPLimit:  wipLimit,
		CreatedAt: stage.CreatedAt.Time,
		UpdatedAt: stage.UpdatedAt.Time,
	}
}
