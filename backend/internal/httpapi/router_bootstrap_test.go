package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	"kompleteflow/backend/internal/app"
	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/identity"
	"kompleteflow/backend/internal/store"
)

func TestBootstrapSessionRouteReturnsActiveCompanyOverview(t *testing.T) {
	gin.SetMode(gin.TestMode)

	now := time.Date(2026, time.April, 24, 8, 0, 0, 0, time.UTC)
	persistence := newHTTPBootstrapStore(now)
	provider := identity.NewFakeProvider()
	user := provider.SeedUser("owner@example.com", "owner", "Owner")
	org := provider.SeedOrganization("Owner Co", "owner-co", user.ID)
	token := provider.IssueToken(user.ID, org.ID, "org:admin")
	seedHTTPBootstrapProject(persistence, org.ID, now)

	router := NewRouter(
		app.NewService(persistence, nil, app.WithIdentityProvider(provider)),
		nil,
		RouterOptions{Logger: discardLogger()},
	)

	req := httptest.NewRequest(http.MethodGet, "/auth/bootstrap", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)

	if res.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", res.Code, res.Body.String())
	}

	var payload struct {
		User struct {
			ID string `json:"id"`
		} `json:"user"`
		Companies []app.CompanyWithRole `json:"companies"`
		ActiveID  *string               `json:"active_company_id"`
		Overview  *struct {
			Projects []domain.Project       `json:"projects"`
			Reports  []domain.ProjectReport `json:"reports"`
		} `json:"active_company_overview"`
		NotificationPrefs domain.NotificationPreferences `json:"notification_preferences"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &payload); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if payload.User.ID != user.ID {
		t.Fatalf("user id = %q, want %q", payload.User.ID, user.ID)
	}
	if payload.ActiveID == nil || *payload.ActiveID != org.ID {
		t.Fatalf("active company id = %#v", payload.ActiveID)
	}
	if len(payload.Companies) != 1 {
		t.Fatalf("companies count = %d, want 1", len(payload.Companies))
	}
	if payload.Overview == nil {
		t.Fatal("expected active company overview")
	}
	if len(payload.Overview.Projects) != 1 || payload.Overview.Projects[0].ID != "prj_owner" {
		t.Fatalf("projects = %#v", payload.Overview.Projects)
	}
	if len(payload.Overview.Reports) != 1 || payload.Overview.Reports[0].ItemCount != 2 {
		t.Fatalf("reports = %#v", payload.Overview.Reports)
	}
	if payload.NotificationPrefs.UserID != user.ID {
		t.Fatalf("notification preferences user id = %q", payload.NotificationPrefs.UserID)
	}
}

func TestBootstrapSessionRouteAllowsNoActiveCompany(t *testing.T) {
	gin.SetMode(gin.TestMode)

	now := time.Date(2026, time.April, 24, 8, 0, 0, 0, time.UTC)
	persistence := newHTTPBootstrapStore(now)
	provider := identity.NewFakeProvider()
	user := provider.SeedUser("member@example.com", "member", "Member")
	firstOrg := provider.SeedOrganization("First Co", "first-co", user.ID)
	secondOrg := provider.SeedOrganization("Second Co", "second-co", user.ID)
	token := provider.IssueToken(user.ID, "", "")

	router := NewRouter(
		app.NewService(persistence, nil, app.WithIdentityProvider(provider)),
		nil,
		RouterOptions{Logger: discardLogger()},
	)

	req := httptest.NewRequest(http.MethodGet, "/auth/bootstrap", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)

	if res.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", res.Code, res.Body.String())
	}

	var payload struct {
		Companies []app.CompanyWithRole `json:"companies"`
		ActiveID  *string               `json:"active_company_id"`
		Overview  *json.RawMessage      `json:"active_company_overview"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &payload); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if payload.ActiveID != nil {
		t.Fatalf("active company id = %#v, want nil", payload.ActiveID)
	}
	if payload.Overview != nil {
		t.Fatalf("active company overview = %#v, want nil", payload.Overview)
	}
	if len(payload.Companies) != 2 {
		t.Fatalf("companies count = %d, want 2", len(payload.Companies))
	}
	companyIDs := []string{payload.Companies[0].Company.ID, payload.Companies[1].Company.ID}
	sort.Strings(companyIDs)
	if companyIDs[0] != firstOrg.ID || companyIDs[1] != secondOrg.ID {
		t.Fatalf("company ids = %v", companyIDs)
	}
}

func TestBootstrapSessionRouteRequiresAuthentication(t *testing.T) {
	gin.SetMode(gin.TestMode)

	router := NewRouter(
		app.NewService(newHTTPBootstrapStore(time.Now()), nil, app.WithIdentityProvider(identity.NewFakeProvider())),
		nil,
		RouterOptions{Logger: discardLogger()},
	)

	req := httptest.NewRequest(http.MethodGet, "/auth/bootstrap", nil)
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)

	if res.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d body=%s", res.Code, res.Body.String())
	}
}

type httpBootstrapStore struct {
	store.Store

	now                time.Time
	users              map[string]domain.User
	companies          map[string]domain.Company
	companyMemberships map[string]domain.CompanyMembership
	projectMemberships map[string]domain.ProjectMembership
	projects           map[string]domain.Project
	stages             map[string][]domain.Stage
	items              map[string]domain.WorkItem
	notificationPrefs  map[string]domain.NotificationPreferences
	pushTokens         map[string]domain.PushToken
}

func newHTTPBootstrapStore(now time.Time) *httpBootstrapStore {
	return &httpBootstrapStore{
		now:                now,
		users:              map[string]domain.User{},
		companies:          map[string]domain.Company{},
		companyMemberships: map[string]domain.CompanyMembership{},
		projectMemberships: map[string]domain.ProjectMembership{},
		projects:           map[string]domain.Project{},
		stages:             map[string][]domain.Stage{},
		items:              map[string]domain.WorkItem{},
		notificationPrefs:  map[string]domain.NotificationPreferences{},
		pushTokens:         map[string]domain.PushToken{},
	}
}

func (s *httpBootstrapStore) WithWrite(fn func(store.RepositorySet)) error {
	fn(s)
	return nil
}

func (s *httpBootstrapStore) WithRead(fn func(store.RepositorySet)) error {
	fn(s)
	return nil
}

func (s *httpBootstrapStore) Close() error {
	return nil
}

func (s *httpBootstrapStore) Now() time.Time {
	return s.now
}

func (s *httpBootstrapStore) CreateUser(user domain.User) {
	s.users[user.ID] = user
}

func (s *httpBootstrapStore) UpdateUser(user domain.User) {
	s.users[user.ID] = user
}

func (s *httpBootstrapStore) ReassignUserID(oldID, newID string) bool {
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

func (s *httpBootstrapStore) User(id string) (domain.User, bool) {
	user, ok := s.users[id]
	return user, ok
}

func (s *httpBootstrapStore) UserByEmail(email string) (domain.User, bool) {
	normalizedEmail := strings.TrimSpace(email)
	for _, user := range s.users {
		if strings.EqualFold(user.Email, normalizedEmail) {
			return user, true
		}
	}
	return domain.User{}, false
}

func (s *httpBootstrapStore) CreateCompany(company domain.Company) {
	s.companies[company.ID] = company
}

func (s *httpBootstrapStore) Company(id string) (domain.Company, bool) {
	company, ok := s.companies[id]
	return company, ok
}

func (s *httpBootstrapStore) CompaniesByIDs(ids []string) map[string]domain.Company {
	companies := make(map[string]domain.Company, len(ids))
	for _, id := range ids {
		if company, ok := s.companies[id]; ok {
			companies[id] = company
		}
	}
	return companies
}

func (s *httpBootstrapStore) CompaniesForUser(userID string) []domain.CompanyMembership {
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

func (s *httpBootstrapStore) SetCompanyMembership(membership domain.CompanyMembership) {
	s.companyMemberships[membership.CompanyID+":"+membership.UserID] = membership
}

func (s *httpBootstrapStore) ReplaceUserCompanyMemberships(userID string, memberships []domain.CompanyMembership) {
	for key, membership := range s.companyMemberships {
		if membership.UserID == userID {
			delete(s.companyMemberships, key)
		}
	}
	for _, membership := range memberships {
		s.SetCompanyMembership(membership)
	}
}

func (s *httpBootstrapStore) CompanyMembership(companyID, userID string) (domain.CompanyMembership, bool) {
	membership, ok := s.companyMemberships[companyID+":"+userID]
	return membership, ok
}

func (s *httpBootstrapStore) SetProjectMembership(membership domain.ProjectMembership) {
	s.projectMemberships[membership.ProjectID+":"+membership.UserID] = membership
}

func (s *httpBootstrapStore) DeleteProjectMembership(projectID, userID string) {
	delete(s.projectMemberships, projectID+":"+userID)
}

func (s *httpBootstrapStore) ProjectMembership(projectID, userID string) (domain.ProjectMembership, bool) {
	membership, ok := s.projectMemberships[projectID+":"+userID]
	return membership, ok
}

func (s *httpBootstrapStore) SetNotificationPreferences(preferences domain.NotificationPreferences) {
	s.notificationPrefs[preferences.UserID] = preferences
}

func (s *httpBootstrapStore) NotificationPreferences(userID string) (domain.NotificationPreferences, bool) {
	preferences, ok := s.notificationPrefs[userID]
	return preferences, ok
}

func (s *httpBootstrapStore) UpsertPushToken(token domain.PushToken) {
	s.pushTokens[token.Token] = token
}

func (s *httpBootstrapStore) DeletePushToken(userID, token string) bool {
	stored, ok := s.pushTokens[token]
	if !ok || stored.UserID != userID {
		return false
	}
	delete(s.pushTokens, token)
	return true
}

func (s *httpBootstrapStore) PushTokensForUser(userID string) []domain.PushToken {
	tokens := make([]domain.PushToken, 0)
	for _, token := range s.pushTokens {
		if token.UserID == userID && token.Enabled {
			tokens = append(tokens, token)
		}
	}
	return tokens
}

func (s *httpBootstrapStore) SetPushTokenEnabled(token string, enabled bool, updatedAt time.Time) bool {
	stored, ok := s.pushTokens[token]
	if !ok {
		return false
	}
	stored.Enabled = enabled
	stored.UpdatedAt = updatedAt
	s.pushTokens[token] = stored
	return true
}

func (s *httpBootstrapStore) CreateProject(project domain.Project) {
	s.projects[project.ID] = project
}

func (s *httpBootstrapStore) ProjectsByCompany(companyID string) []domain.Project {
	projects := make([]domain.Project, 0)
	for _, project := range s.projects {
		if project.CompanyID == companyID {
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

func (s *httpBootstrapStore) ProjectsByCompanyForUser(companyID, userID string) []domain.Project {
	projects := make([]domain.Project, 0)
	for _, project := range s.projects {
		membership, ok := s.CompanyMembership(companyID, userID)
		if ok && membership.UserID == userID && project.CompanyID == companyID {
			projects = append(projects, project)
		}
	}
	return projects
}

func (s *httpBootstrapStore) SetStages(projectID string, stages []domain.Stage) {
	s.stages[projectID] = append([]domain.Stage(nil), stages...)
}

func (s *httpBootstrapStore) StagesByProjectIDs(projectIDs []string) map[string][]domain.Stage {
	stages := make(map[string][]domain.Stage, len(projectIDs))
	for _, projectID := range projectIDs {
		stages[projectID] = append([]domain.Stage(nil), s.stages[projectID]...)
	}
	return stages
}

func (s *httpBootstrapStore) PutItem(item domain.WorkItem) {
	s.items[item.ProjectID+":"+item.ID] = item
}

func (s *httpBootstrapStore) Items(projectID string) []domain.WorkItem {
	items := make([]domain.WorkItem, 0)
	for key, item := range s.items {
		if strings.HasPrefix(key, projectID+":") {
			items = append(items, item)
		}
	}
	sort.Slice(items, func(left, right int) bool {
		if items[left].CreatedAt.Equal(items[right].CreatedAt) {
			return items[left].ID < items[right].ID
		}
		return items[left].CreatedAt.Before(items[right].CreatedAt)
	})
	return items
}

func (s *httpBootstrapStore) ItemsByProjectIDs(projectIDs []string) map[string][]domain.WorkItem {
	items := make(map[string][]domain.WorkItem, len(projectIDs))
	for _, projectID := range projectIDs {
		items[projectID] = s.Items(projectID)
	}
	return items
}

func (s *httpBootstrapStore) PendingProjectInvitationsByCompanyEmail(string, string) []domain.PendingProjectInvitation {
	return nil
}

func (s *httpBootstrapStore) reassignUserReferences(oldID, newID string) {
	for key, membership := range s.companyMemberships {
		if membership.UserID != oldID {
			continue
		}
		delete(s.companyMemberships, key)
		membership.UserID = newID
		s.companyMemberships[membership.CompanyID+":"+membership.UserID] = membership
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
			key = membership.ProjectID + ":" + membership.UserID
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
}

func seedHTTPBootstrapProject(persistence *httpBootstrapStore, companyID string, now time.Time) {
	persistence.CreateProject(domain.Project{
		ID:          "prj_owner",
		CompanyID:   companyID,
		Name:        "Owner Project",
		KeyPrefix:   "OWN",
		Description: "Owner project",
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	persistence.SetStages("prj_owner", []domain.Stage{
		{ID: "stg_todo", ProjectID: "prj_owner", Name: "Todo", Order: 0, Category: domain.StageCategoryTodo, CreatedAt: now, UpdatedAt: now},
		{ID: "stg_done", ProjectID: "prj_owner", Name: "Done", Order: 1, Category: domain.StageCategoryDone, CreatedAt: now, UpdatedAt: now},
	})
	persistence.PutItem(domain.WorkItem{
		ID:        "itm_todo",
		ProjectID: "prj_owner",
		Key:       "OWN-1",
		Title:     "Todo",
		StageID:   "stg_todo",
		Priority:  "medium",
		Progress:  0,
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.PutItem(domain.WorkItem{
		ID:        "itm_done",
		ProjectID: "prj_owner",
		Key:       "OWN-2",
		Title:     "Done",
		StageID:   "stg_done",
		Priority:  "medium",
		Progress:  100,
		CreatedAt: now,
		UpdatedAt: now,
	})
}

var _ store.Store = (*httpBootstrapStore)(nil)
