package app

import (
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
)

func TestCreateProjectAllowsReusedKeyPrefixAcrossCompanies(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	admin := domain.User{
		ID:        "usr_admin",
		Username:  "admin",
		Email:     "admin@example.com",
		CreatedAt: now,
		UpdatedAt: now,
	}
	persistence.CreateUser(admin)

	for _, company := range []domain.Company{
		{ID: "org_alpha", Name: "Alpha", Slug: "alpha", CreatedAt: now, UpdatedAt: now},
		{ID: "org_beta", Name: "Beta", Slug: "beta", CreatedAt: now, UpdatedAt: now},
	} {
		persistence.CreateCompany(company)
		persistence.SetCompanyMembership(domain.CompanyMembership{
			CompanyID: company.ID,
			UserID:    admin.ID,
			Role:      domain.CompanyRoleAdmin,
			CreatedAt: now,
			UpdatedAt: now,
		})
	}

	alphaProject, err := service.CreateProject(admin.ID, CreateProjectInput{
		CompanyID: "org_alpha",
		Name:      "Alpha Delivery",
		KeyPrefix: "KFL",
	})
	if err != nil {
		t.Fatalf("create alpha project: %v", err)
	}

	betaProject, err := service.CreateProject(admin.ID, CreateProjectInput{
		CompanyID: "org_beta",
		Name:      "Beta Delivery",
		KeyPrefix: "KFL",
	})
	if err != nil {
		t.Fatalf("create beta project: %v", err)
	}

	if alphaProject.KeyPrefix != "KFL" || betaProject.KeyPrefix != "KFL" {
		t.Fatalf("unexpected key prefixes: %#v %#v", alphaProject, betaProject)
	}
	if alphaProject.ID == betaProject.ID {
		t.Fatalf("expected distinct project ids, got %q", alphaProject.ID)
	}
}

func TestCreateItemAllowsMatchingItemKeyAcrossProjects(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	admin := domain.User{
		ID:        "usr_admin",
		Username:  "admin",
		Email:     "admin@example.com",
		CreatedAt: now,
		UpdatedAt: now,
	}
	persistence.CreateUser(admin)

	for _, company := range []domain.Company{
		{ID: "org_alpha", Name: "Alpha", Slug: "alpha", CreatedAt: now, UpdatedAt: now},
		{ID: "org_beta", Name: "Beta", Slug: "beta", CreatedAt: now, UpdatedAt: now},
	} {
		persistence.CreateCompany(company)
		persistence.SetCompanyMembership(domain.CompanyMembership{
			CompanyID: company.ID,
			UserID:    admin.ID,
			Role:      domain.CompanyRoleAdmin,
			CreatedAt: now,
			UpdatedAt: now,
		})
	}

	alphaProject, err := service.CreateProject(admin.ID, CreateProjectInput{
		CompanyID: "org_alpha",
		Name:      "Alpha Delivery",
		KeyPrefix: "KFL",
	})
	if err != nil {
		t.Fatalf("create alpha project: %v", err)
	}

	betaProject, err := service.CreateProject(admin.ID, CreateProjectInput{
		CompanyID: "org_beta",
		Name:      "Beta Delivery",
		KeyPrefix: "KFL",
	})
	if err != nil {
		t.Fatalf("create beta project: %v", err)
	}

	alphaItem, err := service.CreateItem(admin.ID, alphaProject.ID, CreateItemInput{
		Title:    "Alpha item",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create alpha item: %v", err)
	}

	betaItem, err := service.CreateItem(admin.ID, betaProject.ID, CreateItemInput{
		Title:    "Beta item",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create beta item: %v", err)
	}

	if alphaItem.Key != "KFL-1" || betaItem.Key != "KFL-1" {
		t.Fatalf("unexpected keys: %#v %#v", alphaItem, betaItem)
	}
	if alphaItem.ProjectID == betaItem.ProjectID {
		t.Fatalf("expected different project ids, got %q", alphaItem.ProjectID)
	}
}
