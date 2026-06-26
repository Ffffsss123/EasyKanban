package app

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/store"
)

type testStore struct {
	store.Store

	now                time.Time
	nextID             int
	users              map[string]domain.User
	companies          map[string]domain.Company
	companyMemberships map[string]domain.CompanyMembership
	projects           map[string]domain.Project
	projectSequences   map[string]int
	projectMemberships map[string]domain.ProjectMembership
	notificationPrefs  map[string]domain.NotificationPreferences
	pushTokens         map[string]domain.PushToken
	shares             map[string]domain.ShareGrant
	stages             map[string][]domain.Stage
	items              map[string]domain.WorkItem
	attachments        map[string]domain.Attachment
	comments           map[string]domain.Comment
	activityEvents     []domain.ActivityEvent
}

func newTestStore(now time.Time) *testStore {
	return &testStore{
		now:                now,
		users:              map[string]domain.User{},
		companies:          map[string]domain.Company{},
		companyMemberships: map[string]domain.CompanyMembership{},
		projects:           map[string]domain.Project{},
		projectSequences:   map[string]int{},
		projectMemberships: map[string]domain.ProjectMembership{},
		notificationPrefs:  map[string]domain.NotificationPreferences{},
		pushTokens:         map[string]domain.PushToken{},
		shares:             map[string]domain.ShareGrant{},
		stages:             map[string][]domain.Stage{},
		items:              map[string]domain.WorkItem{},
		attachments:        map[string]domain.Attachment{},
		comments:           map[string]domain.Comment{},
	}
}

func (s *testStore) WithWrite(fn func(store.RepositorySet)) error {
	fn(s)
	return nil
}

func (s *testStore) WithRead(fn func(store.RepositorySet)) error {
	fn(s)
	return nil
}

func (s *testStore) Close() error {
	return nil
}

func (s *testStore) Now() time.Time {
	if s.now.IsZero() {
		return time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	}
	return s.now
}

func (s *testStore) NewID(prefix string) string {
	s.nextID++
	return fmt.Sprintf("%s_%06d", prefix, s.nextID)
}

func (s *testStore) CreateUser(user domain.User) {
	s.users[user.ID] = user
}

func (s *testStore) UpdateUser(user domain.User) {
	s.users[user.ID] = user
}

func (s *testStore) ReassignUserID(oldID, newID string) bool {
	oldID = strings.TrimSpace(oldID)
	newID = strings.TrimSpace(newID)
	user, ok := s.users[oldID]
	if !ok || oldID == "" || newID == "" {
		return false
	}
	if oldID != newID {
		if _, exists := s.users[newID]; exists {
			return false
		}
		delete(s.users, oldID)
		user.ID = newID
		s.users[newID] = user
	}
	s.reassignUserReferences(oldID, newID)
	return true
}

func (s *testStore) User(id string) (domain.User, bool) {
	user, ok := s.users[id]
	return user, ok
}

func (s *testStore) UserByEmail(email string) (domain.User, bool) {
	normalizedEmail := strings.TrimSpace(email)
	for _, user := range s.users {
		if strings.EqualFold(user.Email, normalizedEmail) {
			return user, true
		}
	}
	return domain.User{}, false
}

func (s *testStore) UsersPage(afterID string, limit int) []domain.User {
	if limit <= 0 {
		return nil
	}
	users := make([]domain.User, 0, len(s.users))
	for _, user := range s.users {
		if user.ID <= afterID {
			continue
		}
		users = append(users, user)
	}
	sort.Slice(users, func(left, right int) bool {
		return users[left].ID < users[right].ID
	})
	if len(users) > limit {
		users = users[:limit]
	}
	return users
}

func (s *testStore) UsersByIDs(ids []string) map[string]domain.User {
	users := make(map[string]domain.User, len(ids))
	for _, id := range ids {
		if user, ok := s.users[id]; ok {
			users[id] = user
		}
	}
	return users
}

func (s *testStore) SetNotificationPreferences(preferences domain.NotificationPreferences) {
	s.notificationPrefs[preferences.UserID] = preferences
}

func (s *testStore) NotificationPreferences(userID string) (domain.NotificationPreferences, bool) {
	preferences, ok := s.notificationPrefs[userID]
	return preferences, ok
}

func (s *testStore) UpsertPushToken(token domain.PushToken) {
	if existing, ok := s.pushTokens[token.Token]; ok && token.CreatedAt.IsZero() {
		token.CreatedAt = existing.CreatedAt
	}
	s.pushTokens[token.Token] = token
}

func (s *testStore) DeletePushToken(userID, token string) bool {
	stored, ok := s.pushTokens[token]
	if !ok || stored.UserID != userID {
		return false
	}
	delete(s.pushTokens, token)
	return true
}

func (s *testStore) PushTokensForUser(userID string) []domain.PushToken {
	tokens := make([]domain.PushToken, 0)
	for _, token := range s.pushTokens {
		if token.UserID == userID && token.Enabled {
			tokens = append(tokens, token)
		}
	}
	sort.Slice(tokens, func(left, right int) bool {
		return tokens[left].Token < tokens[right].Token
	})
	return tokens
}

func (s *testStore) SetPushTokenEnabled(token string, enabled bool, updatedAt time.Time) bool {
	stored, ok := s.pushTokens[token]
	if !ok {
		return false
	}
	stored.Enabled = enabled
	stored.UpdatedAt = updatedAt
	s.pushTokens[token] = stored
	return true
}

func (s *testStore) CreateCompany(company domain.Company) {
	s.companies[company.ID] = company
}

func (s *testStore) Company(id string) (domain.Company, bool) {
	company, ok := s.companies[id]
	return company, ok
}

func (s *testStore) CompaniesByIDs(ids []string) map[string]domain.Company {
	companies := make(map[string]domain.Company, len(ids))
	for _, id := range ids {
		if company, ok := s.companies[id]; ok {
			companies[id] = company
		}
	}
	return companies
}

func (s *testStore) CompaniesForUser(userID string) []domain.CompanyMembership {
	memberships := make([]domain.CompanyMembership, 0)
	for _, membership := range s.companyMemberships {
		if membership.UserID == userID {
			memberships = append(memberships, membership)
		}
	}
	sort.Slice(memberships, func(left, right int) bool {
		if memberships[left].CreatedAt.Equal(memberships[right].CreatedAt) {
			return memberships[left].CompanyID < memberships[right].CompanyID
		}
		return memberships[left].CreatedAt.Before(memberships[right].CreatedAt)
	})
	return memberships
}

func (s *testStore) CreateProject(project domain.Project) {
	s.projects[project.ID] = project
}

func (s *testStore) Project(id string) (domain.Project, bool) {
	project, ok := s.projects[id]
	return project, ok
}

func (s *testStore) ProjectByCompanyKeyPrefix(companyID, keyPrefix string) (domain.Project, bool) {
	for _, project := range s.projects {
		if project.CompanyID == companyID && project.KeyPrefix == keyPrefix {
			return project, true
		}
	}
	return domain.Project{}, false
}

func (s *testStore) SetCompanyMembership(membership domain.CompanyMembership) {
	s.companyMemberships[s.companyMembershipKey(membership.CompanyID, membership.UserID)] = membership
}

func (s *testStore) ReplaceUserCompanyMemberships(userID string, memberships []domain.CompanyMembership) {
	for key, membership := range s.companyMemberships {
		if membership.UserID == userID {
			delete(s.companyMemberships, key)
		}
	}
	for _, membership := range memberships {
		s.SetCompanyMembership(membership)
	}
}

func (s *testStore) CompanyMembership(companyID, userID string) (domain.CompanyMembership, bool) {
	membership, ok := s.companyMemberships[s.companyMembershipKey(companyID, userID)]
	return membership, ok
}

func (s *testStore) CompanyMembers(companyID string) []domain.CompanyMembership {
	memberships := make([]domain.CompanyMembership, 0)
	for _, membership := range s.companyMemberships {
		if membership.CompanyID == companyID {
			memberships = append(memberships, membership)
		}
	}
	sort.Slice(memberships, func(left, right int) bool {
		if memberships[left].CreatedAt.Equal(memberships[right].CreatedAt) {
			return memberships[left].UserID < memberships[right].UserID
		}
		return memberships[left].CreatedAt.Before(memberships[right].CreatedAt)
	})
	return memberships
}

func (s *testStore) ProjectsByCompany(companyID string) []domain.Project {
	projects := make([]domain.Project, 0)
	for _, project := range s.projects {
		if project.CompanyID == companyID && project.ArchivedAt == nil {
			projects = append(projects, project)
		}
	}
	sort.Slice(projects, func(left, right int) bool {
		if projects[left].CreatedAt.Equal(projects[right].CreatedAt) {
			return projects[left].ID < projects[right].ID
		}
		return projects[left].CreatedAt.Before(projects[right].CreatedAt)
	})
	return projects
}

func (s *testStore) ArchivedProjectsByCompany(companyID string) []domain.Project {
	projects := make([]domain.Project, 0)
	for _, project := range s.projects {
		if project.CompanyID == companyID && project.ArchivedAt != nil {
			projects = append(projects, project)
		}
	}
	sort.Slice(projects, func(left, right int) bool {
		if projects[left].ArchivedAt != nil && projects[right].ArchivedAt != nil && !projects[left].ArchivedAt.Equal(*projects[right].ArchivedAt) {
			return projects[left].ArchivedAt.After(*projects[right].ArchivedAt)
		}
		if projects[left].CreatedAt.Equal(projects[right].CreatedAt) {
			return projects[left].ID < projects[right].ID
		}
		return projects[left].CreatedAt.Before(projects[right].CreatedAt)
	})
	return projects
}

func (s *testStore) ProjectsByCompanyForUser(companyID, userID string) []domain.Project {
	projects := make([]domain.Project, 0)
	for _, membership := range s.projectMemberships {
		if membership.UserID != userID {
			continue
		}
		project, ok := s.projects[membership.ProjectID]
		if ok && project.CompanyID == companyID && project.ArchivedAt == nil {
			projects = append(projects, project)
		}
	}
	sort.Slice(projects, func(left, right int) bool {
		if projects[left].CreatedAt.Equal(projects[right].CreatedAt) {
			return projects[left].ID < projects[right].ID
		}
		return projects[left].CreatedAt.Before(projects[right].CreatedAt)
	})
	return projects
}

func (s *testStore) ArchivedProjectsByCompanyForUser(companyID, userID string) []domain.Project {
	projects := make([]domain.Project, 0)
	for _, membership := range s.projectMemberships {
		if membership.UserID != userID {
			continue
		}
		project, ok := s.projects[membership.ProjectID]
		if ok && project.CompanyID == companyID && project.ArchivedAt != nil {
			projects = append(projects, project)
		}
	}
	sort.Slice(projects, func(left, right int) bool {
		if projects[left].ArchivedAt != nil && projects[right].ArchivedAt != nil && !projects[left].ArchivedAt.Equal(*projects[right].ArchivedAt) {
			return projects[left].ArchivedAt.After(*projects[right].ArchivedAt)
		}
		if projects[left].CreatedAt.Equal(projects[right].CreatedAt) {
			return projects[left].ID < projects[right].ID
		}
		return projects[left].CreatedAt.Before(projects[right].CreatedAt)
	})
	return projects
}

func (s *testStore) UpdateProjectName(projectID, name string, updatedAt time.Time) (domain.Project, bool) {
	project, ok := s.projects[projectID]
	if !ok {
		return domain.Project{}, false
	}
	project.Name = name
	project.UpdatedAt = updatedAt
	s.projects[projectID] = project
	return project, true
}

func (s *testStore) SetProjectArchivedAt(projectID string, archivedAt *time.Time, updatedAt time.Time) (domain.Project, bool) {
	project, ok := s.projects[projectID]
	if !ok {
		return domain.Project{}, false
	}
	project.ArchivedAt = archivedAt
	project.UpdatedAt = updatedAt
	s.projects[projectID] = project
	return project, true
}

func (s *testStore) DeleteProject(projectID string) bool {
	if _, ok := s.projects[projectID]; !ok {
		return false
	}
	delete(s.projects, projectID)
	delete(s.stages, projectID)
	delete(s.projectSequences, projectID)
	for key, membership := range s.projectMemberships {
		if membership.ProjectID == projectID {
			delete(s.projectMemberships, key)
		}
	}
	for key, item := range s.items {
		if item.ProjectID == projectID {
			delete(s.items, key)
		}
	}
	for attachmentID, attachment := range s.attachments {
		if attachment.ProjectID == projectID {
			delete(s.attachments, attachmentID)
		}
	}
	for commentID, comment := range s.comments {
		if comment.ProjectID == projectID {
			delete(s.comments, commentID)
		}
	}
	for shareID, grant := range s.shares {
		if grant.ProjectID == projectID {
			delete(s.shares, shareID)
		}
	}
	nextEvents := s.activityEvents[:0]
	for _, event := range s.activityEvents {
		if event.ProjectID != projectID {
			nextEvents = append(nextEvents, event)
		}
	}
	s.activityEvents = nextEvents
	return true
}

func (s *testStore) ProjectIDsForUserPage(userID, afterProjectID string, limit int) []string {
	if limit <= 0 {
		return nil
	}
	projectIDs := make([]string, 0)
	for _, membership := range s.projectMemberships {
		if membership.UserID != userID || membership.ProjectID <= afterProjectID {
			continue
		}
		projectIDs = append(projectIDs, membership.ProjectID)
	}
	sort.Strings(projectIDs)
	if len(projectIDs) > limit {
		projectIDs = projectIDs[:limit]
	}
	return projectIDs
}

func (s *testStore) ProjectMembership(projectID, userID string) (domain.ProjectMembership, bool) {
	membership, ok := s.projectMemberships[s.projectMembershipKey(projectID, userID)]
	return membership, ok
}

func (s *testStore) ProjectMembers(projectID string) []domain.ProjectMembership {
	memberships := make([]domain.ProjectMembership, 0)
	for _, membership := range s.projectMemberships {
		if membership.ProjectID == projectID {
			memberships = append(memberships, membership)
		}
	}
	sort.Slice(memberships, func(left, right int) bool {
		return memberships[left].UserID < memberships[right].UserID
	})
	return memberships
}

func (s *testStore) SetProjectMembership(membership domain.ProjectMembership) {
	s.projectMemberships[s.projectMembershipKey(membership.ProjectID, membership.UserID)] = membership
}

func (s *testStore) SetStages(projectID string, stages []domain.Stage) {
	s.stages[projectID] = append([]domain.Stage(nil), stages...)
}

func (s *testStore) Stages(projectID string) []domain.Stage {
	return append([]domain.Stage(nil), s.stages[projectID]...)
}

func (s *testStore) StagesByProjectIDs(projectIDs []string) map[string][]domain.Stage {
	stages := make(map[string][]domain.Stage, len(projectIDs))
	for _, projectID := range projectIDs {
		stages[projectID] = append([]domain.Stage(nil), s.stages[projectID]...)
	}
	return stages
}

func (s *testStore) Stage(projectID, stageID string) (domain.Stage, bool) {
	for _, stage := range s.stages[projectID] {
		if stage.ID == stageID {
			return stage, true
		}
	}
	return domain.Stage{}, false
}

func (s *testStore) NextWorkItemKey(project domain.Project) string {
	s.projectSequences[project.ID]++
	return domain.NewWorkItemKey(project.KeyPrefix, s.projectSequences[project.ID])
}

func (s *testStore) PutItem(item domain.WorkItem) {
	s.items[s.itemKey(item.ProjectID, item.ID)] = item
}

func (s *testStore) DeleteItem(projectID, itemID string) bool {
	key := s.itemKey(projectID, itemID)
	if _, ok := s.items[key]; !ok {
		return false
	}
	delete(s.items, key)
	for attachmentID, attachment := range s.attachments {
		if attachment.ProjectID == projectID && attachment.WorkItemID == itemID {
			delete(s.attachments, attachmentID)
		}
	}
	for commentID, comment := range s.comments {
		if comment.ProjectID == projectID && comment.WorkItemID == itemID {
			delete(s.comments, commentID)
		}
	}
	return true
}

func (s *testStore) Item(projectID, itemID string) (domain.WorkItem, bool) {
	item, ok := s.items[s.itemKey(projectID, itemID)]
	return item, ok
}

func (s *testStore) Items(projectID string) []domain.WorkItem {
	items := make([]domain.WorkItem, 0)
	for key, item := range s.items {
		if strings.HasPrefix(key, projectID+":") {
			items = append(items, item)
		}
	}
	sort.Slice(items, func(left, right int) bool {
		if items[left].StageID != items[right].StageID {
			return items[left].StageID < items[right].StageID
		}
		if items[left].SortOrder != items[right].SortOrder {
			return items[left].SortOrder < items[right].SortOrder
		}
		if items[left].CreatedAt.Equal(items[right].CreatedAt) {
			return items[left].ID < items[right].ID
		}
		return items[left].CreatedAt.Before(items[right].CreatedAt)
	})
	return items
}

func (s *testStore) ItemsByProjectIDs(projectIDs []string) map[string][]domain.WorkItem {
	items := make(map[string][]domain.WorkItem, len(projectIDs))
	for _, projectID := range projectIDs {
		items[projectID] = s.Items(projectID)
	}
	return items
}

func (s *testStore) AddAttachment(attachment domain.Attachment) {
	if strings.TrimSpace(attachment.Source) == "" {
		attachment.Source = domain.AttachmentSourceDirect
	}
	s.attachments[attachment.ID] = attachment
}

func (s *testStore) Attachments(projectID string) []domain.Attachment {
	attachments := make([]domain.Attachment, 0)
	for _, attachment := range s.attachments {
		if attachment.ProjectID == projectID {
			attachments = append(attachments, attachment)
		}
	}
	sort.Slice(attachments, func(left, right int) bool {
		if attachments[left].CreatedAt.Equal(attachments[right].CreatedAt) {
			return attachments[left].ID < attachments[right].ID
		}
		return attachments[left].CreatedAt.Before(attachments[right].CreatedAt)
	})
	return attachments
}

func (s *testStore) DeleteAttachment(projectID, itemID, attachmentID string) bool {
	attachment, ok := s.attachments[attachmentID]
	if !ok || attachment.ProjectID != projectID || attachment.WorkItemID != itemID {
		return false
	}
	delete(s.attachments, attachmentID)
	return true
}

func (s *testStore) AddComment(comment domain.Comment) {
	s.comments[comment.ID] = comment
}

func (s *testStore) Comments(projectID string) []domain.Comment {
	comments := make([]domain.Comment, 0)
	for _, comment := range s.comments {
		if comment.ProjectID == projectID {
			comments = append(comments, comment)
		}
	}
	sort.Slice(comments, func(left, right int) bool {
		if comments[left].CreatedAt.Equal(comments[right].CreatedAt) {
			return comments[left].ID < comments[right].ID
		}
		return comments[left].CreatedAt.Before(comments[right].CreatedAt)
	})
	return comments
}

func (s *testStore) AddActivity(event domain.ActivityEvent) {
	s.activityEvents = append(s.activityEvents, event)
}

func (s *testStore) Activity(projectID string) []domain.ActivityEvent {
	events := make([]domain.ActivityEvent, 0)
	for _, event := range s.activityEvents {
		if event.ProjectID == projectID {
			events = append(events, event)
		}
	}
	sort.Slice(events, func(left, right int) bool {
		if events[left].CreatedAt.Equal(events[right].CreatedAt) {
			return events[left].ID < events[right].ID
		}
		return events[left].CreatedAt.Before(events[right].CreatedAt)
	})
	return events
}

func (s *testStore) ActivitiesByScope(companyID string, projectIDs []string) []domain.ActivityEvent {
	projectIDsByID := map[string]struct{}{}
	for _, projectID := range projectIDs {
		projectIDsByID[projectID] = struct{}{}
	}

	events := make([]domain.ActivityEvent, 0)
	for _, event := range s.activityEvents {
		_, isProjectActivity := projectIDsByID[event.ProjectID]
		if (event.Scope == "company" && event.CompanyID == companyID) || isProjectActivity {
			events = append(events, event)
		}
	}
	sort.Slice(events, func(left, right int) bool {
		if events[left].CreatedAt.Equal(events[right].CreatedAt) {
			return events[left].ID < events[right].ID
		}
		return events[left].CreatedAt.Before(events[right].CreatedAt)
	})
	return events
}

func (s *testStore) AddShare(grant domain.ShareGrant) {
	s.shares[grant.ID] = grant
}

func (s *testStore) ProjectShares(companyID, createdBy string) []domain.ShareGrant {
	grants := make([]domain.ShareGrant, 0)
	for _, grant := range s.shares {
		project, ok := s.projects[grant.ProjectID]
		if !ok || project.CompanyID != companyID || grant.CreatedBy != createdBy {
			continue
		}
		grants = append(grants, grant)
	}
	sort.Slice(grants, func(left, right int) bool {
		if grants[left].CreatedAt.Equal(grants[right].CreatedAt) {
			return grants[left].ID > grants[right].ID
		}
		return grants[left].CreatedAt.After(grants[right].CreatedAt)
	})
	return grants
}

func (s *testStore) ShareByID(shareID string) (domain.ShareGrant, bool) {
	grant, ok := s.shares[shareID]
	return grant, ok
}

func (s *testStore) Share(token string) (domain.ShareGrant, bool) {
	for _, grant := range s.shares {
		if grant.Token == token {
			return grant, true
		}
	}
	return domain.ShareGrant{}, false
}

func (s *testStore) DeleteShare(shareID string) bool {
	if _, ok := s.shares[shareID]; !ok {
		return false
	}
	delete(s.shares, shareID)
	return true
}

func (s *testStore) PendingProjectInvitationsByCompanyEmail(companyID, email string) []domain.PendingProjectInvitation {
	return nil
}

func (s *testStore) reassignUserReferences(oldID, newID string) {
	for key, membership := range s.companyMemberships {
		if membership.UserID != oldID {
			continue
		}
		delete(s.companyMemberships, key)
		membership.UserID = newID
		s.companyMemberships[s.companyMembershipKey(membership.CompanyID, membership.UserID)] = membership
	}
	for key, membership := range s.projectMemberships {
		changedKey := false
		changed := false
		if membership.UserID == oldID {
			delete(s.projectMemberships, key)
			membership.UserID = newID
			changedKey = true
			changed = true
		}
		if membership.InvitedBy == oldID {
			membership.InvitedBy = newID
			changed = true
		}
		if !changed {
			continue
		}
		if changedKey {
			key = s.projectMembershipKey(membership.ProjectID, membership.UserID)
		}
		s.projectMemberships[key] = membership
	}
	if preferences, ok := s.notificationPrefs[oldID]; ok {
		delete(s.notificationPrefs, oldID)
		preferences.UserID = newID
		s.notificationPrefs[newID] = preferences
	}
	for tokenID, token := range s.pushTokens {
		if token.UserID == oldID {
			token.UserID = newID
			s.pushTokens[tokenID] = token
		}
	}
	for key, item := range s.items {
		if item.CreatorUserID == oldID {
			item.CreatorUserID = newID
		}
		if item.AssigneeUserID != nil && *item.AssigneeUserID == oldID {
			item.AssigneeUserID = &newID
		}
		s.items[key] = item
	}
	for attachmentID, attachment := range s.attachments {
		if attachment.UploadedBy == oldID {
			attachment.UploadedBy = newID
			s.attachments[attachmentID] = attachment
		}
	}
	for commentID, comment := range s.comments {
		if comment.AuthorID == oldID {
			comment.AuthorID = newID
			s.comments[commentID] = comment
		}
	}
	for index, event := range s.activityEvents {
		if event.ActorID == oldID {
			event.ActorID = newID
			s.activityEvents[index] = event
		}
	}
	for shareID, grant := range s.shares {
		if grant.CreatedBy == oldID {
			grant.CreatedBy = newID
			s.shares[shareID] = grant
		}
	}
}

func (s *testStore) companyMembershipKey(companyID, userID string) string {
	return companyID + ":" + userID
}

func (s *testStore) projectMembershipKey(projectID, userID string) string {
	return projectID + ":" + userID
}

func (s *testStore) itemKey(projectID, itemID string) string {
	return projectID + ":" + itemID
}
