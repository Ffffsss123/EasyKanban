package app

import "kompleteflow/backend/internal/store"

type UnitOfWork = store.UnitOfWork
type RepositorySet = store.RepositorySet
type Repository = store.RepositorySet

type UserRepository = store.UserRepository
type NotificationRepository = store.NotificationRepository
type CompanyRepository = store.CompanyRepository
type ProjectRepository = store.ProjectRepository
type WorkItemRepository = store.WorkItemRepository
type CollaborationRepository = store.CollaborationRepository
type OperationRepository = store.OperationRepository
type ShareRepository = store.ShareRepository
