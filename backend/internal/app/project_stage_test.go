package app

import (
	"errors"
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
)

func TestUpdateStagesPersistsOptionalWIPLimits(t *testing.T) {
	now := time.Date(2026, time.May, 3, 0, 0, 0, 0, time.UTC)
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
	persistence.CreateCompany(domain.Company{
		ID:        "org_alpha",
		Name:      "Alpha",
		Slug:      "alpha",
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.SetCompanyMembership(domain.CompanyMembership{
		CompanyID: "org_alpha",
		UserID:    admin.ID,
		Role:      domain.CompanyRoleAdmin,
		CreatedAt: now,
		UpdatedAt: now,
	})

	project, err := service.CreateProject(admin.ID, CreateProjectInput{
		CompanyID: "org_alpha",
		Name:      "Alpha Delivery",
		KeyPrefix: "ALP",
	})
	if err != nil {
		t.Fatalf("create project: %v", err)
	}
	stages := persistence.Stages(project.ID)
	if len(stages) < 2 {
		t.Fatalf("expected default stages, got %#v", stages)
	}

	limit := 3
	updated, err := service.UpdateStages(admin.ID, project.ID, UpdateStagesInput{
		Stages: []StageInput{
			{
				ID:       stages[0].ID,
				Name:     stages[0].Name,
				Order:    0,
				Category: stages[0].Category,
			},
			{
				ID:       stages[1].ID,
				Name:     stages[1].Name,
				Order:    1,
				Category: stages[1].Category,
				WIPLimit: &limit,
			},
		},
	})
	if err != nil {
		t.Fatalf("update stages: %v", err)
	}
	if updated[0].WIPLimit != nil {
		t.Fatalf("expected nil WIP limit for first stage, got %v", *updated[0].WIPLimit)
	}
	if updated[1].WIPLimit == nil || *updated[1].WIPLimit != limit {
		t.Fatalf("expected WIP limit %d, got %#v", limit, updated[1].WIPLimit)
	}
}

func TestUpdateStagesRejectsNonPositiveWIPLimits(t *testing.T) {
	now := time.Date(2026, time.May, 3, 0, 0, 0, 0, time.UTC)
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
	persistence.CreateCompany(domain.Company{
		ID:        "org_alpha",
		Name:      "Alpha",
		Slug:      "alpha",
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.SetCompanyMembership(domain.CompanyMembership{
		CompanyID: "org_alpha",
		UserID:    admin.ID,
		Role:      domain.CompanyRoleAdmin,
		CreatedAt: now,
		UpdatedAt: now,
	})

	project, err := service.CreateProject(admin.ID, CreateProjectInput{
		CompanyID: "org_alpha",
		Name:      "Alpha Delivery",
		KeyPrefix: "ALP",
	})
	if err != nil {
		t.Fatalf("create project: %v", err)
	}
	stages := persistence.Stages(project.ID)

	zero := 0
	_, err = service.UpdateStages(admin.ID, project.ID, UpdateStagesInput{
		Stages: []StageInput{
			{
				ID:       stages[0].ID,
				Name:     stages[0].Name,
				Order:    0,
				Category: stages[0].Category,
				WIPLimit: &zero,
			},
		},
	})
	if !errors.Is(err, ErrBadRequest) {
		t.Fatalf("expected bad request, got %v", err)
	}
}
