package store

import (
	"time"

	"kompleteflow/backend/internal/domain"
)

type UnitOfWork interface {
	WithWrite(func(RepositorySet)) error
	WithRead(func(RepositorySet)) error
	Close() error
}

type RepositorySet interface {
	SystemRepository
	UserRepository
	NotificationRepository
	CompanyRepository
	ProjectRepository
	WorkItemRepository
	CollaborationRepository
	OperationRepository
	ShareRepository
}

type Store interface {
	UnitOfWork
	RepositorySet
}

type SystemRepository interface {
	Now() time.Time
	NewID(prefix string) string
}

type UserRepository interface {
	CreateUser(user domain.User)
	UpdateUser(user domain.User)
	ReassignUserID(oldID, newID string) bool
	UserByEmail(email string) (domain.User, bool)
	User(id string) (domain.User, bool)
	UsersPage(afterID string, limit int) []domain.User
	UsersByIDs(ids []string) map[string]domain.User
}

type NotificationRepository interface {
	SetNotificationPreferences(preferences domain.NotificationPreferences)
	NotificationPreferences(userID string) (domain.NotificationPreferences, bool)
	UpsertPushToken(token domain.PushToken)
	DeletePushToken(userID, token string) bool
	PushTokensForUser(userID string) []domain.PushToken
	SetPushTokenEnabled(token string, enabled bool, updatedAt time.Time) bool
}

type CompanyRepository interface {
	CreateCompany(company domain.Company)
	Company(id string) (domain.Company, bool)
	CompanyBySlug(slug string) (domain.Company, bool)
	CompaniesByIDs(ids []string) map[string]domain.Company
	CompaniesForUser(userID string) []domain.CompanyMembership
	SetCompanyMembership(membership domain.CompanyMembership)
	ReplaceUserCompanyMemberships(userID string, memberships []domain.CompanyMembership)
	ReplaceCompanyMemberships(companyID string, memberships []domain.CompanyMembership)
	CompanyMembership(companyID, userID string) (domain.CompanyMembership, bool)
	CompanyMembers(companyID string) []domain.CompanyMembership
}

type ProjectRepository interface {
	CreateProject(project domain.Project)
	Project(id string) (domain.Project, bool)
	ProjectByCompanyKeyPrefix(companyID, keyPrefix string) (domain.Project, bool)
	ProjectsByIDs(ids []string) map[string]domain.Project
	ProjectsByCompany(companyID string) []domain.Project
	ArchivedProjectsByCompany(companyID string) []domain.Project
	ProjectsByCompanyForUser(companyID, userID string) []domain.Project
	ArchivedProjectsByCompanyForUser(companyID, userID string) []domain.Project
	ProjectIDsForUserPage(userID, afterProjectID string, limit int) []string
	UpdateProjectName(projectID, name string, updatedAt time.Time) (domain.Project, bool)
	SetProjectArchivedAt(projectID string, archivedAt *time.Time, updatedAt time.Time) (domain.Project, bool)
	DeleteProject(projectID string) bool
	SetProjectMembership(membership domain.ProjectMembership)
	DeleteProjectMembership(projectID, userID string)
	ProjectMembership(projectID, userID string) (domain.ProjectMembership, bool)
	ProjectMembers(projectID string) []domain.ProjectMembership
	UpsertPendingProjectInvitation(invitation domain.PendingProjectInvitation)
	PendingProjectInvitationsByCompanyEmail(companyID, email string) []domain.PendingProjectInvitation
	MarkPendingProjectInvitationAccepted(invitationID, acceptedUserID string, acceptedAt time.Time)

	SetStages(projectID string, stages []domain.Stage)
	Stages(projectID string) []domain.Stage
	StagesByProjectIDs(projectIDs []string) map[string][]domain.Stage
	Stage(projectID, stageID string) (domain.Stage, bool)
}

type WorkItemRepository interface {
	NextWorkItemKey(project domain.Project) string
	PutItem(item domain.WorkItem)
	DeleteItem(projectID, itemID string) bool
	Item(projectID, itemID string) (domain.WorkItem, bool)
	Items(projectID string) []domain.WorkItem
	ItemsByProjectIDs(projectIDs []string) map[string][]domain.WorkItem
}

type CollaborationRepository interface {
	AddAttachment(attachment domain.Attachment)
	Attachments(projectID string) []domain.Attachment
	DeleteAttachment(projectID, itemID, attachmentID string) bool

	AddComment(comment domain.Comment)
	Comments(projectID string) []domain.Comment

	AddActivity(event domain.ActivityEvent)
	Activity(projectID string) []domain.ActivityEvent
	ActivitiesByScope(companyID string, projectIDs []string) []domain.ActivityEvent
}

type OperationRepository interface {
	AddOperationRun(run domain.OperationRun)
	OperationRuns(companyID string) []domain.OperationRun
}

type ShareRepository interface {
	AddShare(grant domain.ShareGrant)
	ProjectShares(companyID, createdBy string) []domain.ShareGrant
	ShareByID(shareID string) (domain.ShareGrant, bool)
	Share(token string) (domain.ShareGrant, bool)
	DeleteShare(shareID string) bool
}
