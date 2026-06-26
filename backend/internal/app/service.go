package app

import (
	"errors"
	"log/slog"
	"strings"

	"kompleteflow/backend/internal/blob"
	"kompleteflow/backend/internal/identity"
	"kompleteflow/backend/internal/mailer"
	"kompleteflow/backend/internal/push"
	"kompleteflow/backend/internal/ws"
)

var (
	ErrUnauthorized = errors.New("unauthorized")
	ErrForbidden    = errors.New("forbidden")
	ErrNotFound     = errors.New("not found")
	ErrConflict     = errors.New("conflict")
	ErrBadRequest   = errors.New("bad request")
	ErrUnavailable  = errors.New("unavailable")
)

type Service struct {
	uow                     UnitOfWork
	store                   Repository
	projectEvents           ws.ProjectEventBus
	postCommitEvents        *[]ws.Event
	logger                  *slog.Logger
	blobStorage             blob.Storage
	attachmentBucket        string
	attachmentPublicBaseURL string
	mailer                  mailer.Sender
	mailFromAddress         string
	pushSender              push.Sender
	identityProvider        identity.Provider
	allowSelfServeCompanies bool
}

type Option func(*Service)

func NewService(unitOfWork UnitOfWork, projectEvents ws.ProjectEventBus, options ...Option) *Service {
	var repositories Repository
	if unitOfWork != nil {
		var ok bool
		repositories, ok = unitOfWork.(Repository)
		if !ok {
			panic("unit of work does not expose root repositories")
		}
	}
	service := &Service{
		uow:                     unitOfWork,
		store:                   repositories,
		projectEvents:           projectEvents,
		logger:                  slog.Default(),
		blobStorage:             blob.NoopStorage{},
		mailer:                  mailer.NoopSender{},
		pushSender:              push.NoopSender{},
		allowSelfServeCompanies: true,
	}
	for _, option := range options {
		option(service)
	}
	return service
}

type writeScope struct {
	RepositorySet
	events []ws.Event
}

func (scope *writeScope) Emit(event ws.Event) {
	scope.events = append(scope.events, event)
}

// withWriteRepositories runs fn against write-scoped repositories. Events queued
// on the write scope are published only after the write commits.
func (s *Service) withWriteRepositories(fn func(*writeScope)) error {
	if s.uow == nil {
		return ErrUnavailable
	}
	scope := &writeScope{}

	if err := s.uow.WithWrite(func(repositories RepositorySet) {
		scope.RepositorySet = repositories
		fn(scope)
	}); err != nil {
		return err
	}
	s.publishEvents(scope.events)
	return nil
}

func (s *Service) withReadRepositories(fn func(repositories RepositorySet)) error {
	if s.uow == nil {
		return ErrUnavailable
	}
	return s.uow.WithRead(fn)
}

// withWriteStore runs fn against a write-scoped service. Project events emitted
// by that scoped service are published only after the write completes.
func (s *Service) withWriteStore(fn func(*Service)) error {
	if s.uow == nil {
		return ErrUnavailable
	}
	var postCommitEvents []ws.Event
	scopedService := *s
	scopedService.postCommitEvents = &postCommitEvents

	if err := s.uow.WithWrite(func(repositories RepositorySet) {
		scopedService.uow = s.uow
		scopedService.store = repositories
		fn(&scopedService)
	}); err != nil {
		return err
	}
	s.publishEvents(postCommitEvents)
	return nil
}

func (s *Service) withReadStore(fn func(*Service)) error {
	return s.withReadRepositories(func(repositories RepositorySet) {
		scopedService := *s
		scopedService.uow = s.uow
		scopedService.store = repositories
		fn(&scopedService)
	})
}

func WithBlobStorage(storage blob.Storage) Option {
	return func(service *Service) {
		if storage != nil {
			service.blobStorage = storage
		}
	}
}

func WithAttachmentBucket(bucket string) Option {
	return func(service *Service) {
		service.attachmentBucket = strings.TrimSpace(bucket)
	}
}

func WithAttachmentPublicBaseURL(baseURL string) Option {
	return func(service *Service) {
		service.attachmentPublicBaseURL = normalizePublicBaseURL(baseURL)
	}
}

func WithMailer(sender mailer.Sender) Option {
	return func(service *Service) {
		if sender != nil {
			service.mailer = sender
		}
	}
}

func WithPushSender(sender push.Sender) Option {
	return func(service *Service) {
		if sender != nil {
			service.pushSender = sender
		}
	}
}

func WithLogger(logger *slog.Logger) Option {
	return func(service *Service) {
		if logger != nil {
			service.logger = logger
		}
	}
}

func WithMailFromAddress(address string) Option {
	return func(service *Service) {
		service.mailFromAddress = strings.TrimSpace(address)
	}
}

func WithIdentityProvider(provider identity.Provider) Option {
	return func(service *Service) {
		service.identityProvider = provider
	}
}

func WithSelfServeCompanyCreation(enabled bool) Option {
	return func(service *Service) {
		service.allowSelfServeCompanies = enabled
	}
}
