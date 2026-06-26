package httpapi

import (
	"log/slog"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"

	"kompleteflow/backend/internal/app"
	"kompleteflow/backend/internal/ws"
)

type Server struct {
	service            *app.Service
	projectEvents      ws.ProjectEventBus
	rateLimit          gin.HandlerFunc
	logger             *slog.Logger
	upgrader           websocket.Upgrader
	avatarMaxBytes     int64
	attachmentMaxBytes int64
}

type RouterOptions struct {
	RateLimitRequests  int
	RateLimitWindow    time.Duration
	RateLimit          gin.HandlerFunc
	AvatarMaxBytes     int64
	AttachmentMaxBytes int64
	CORSAllowedOrigins []string
	ExposeDocs         bool
	ExposeDocsSet      bool
	Logger             *slog.Logger
}

const (
	defaultAvatarMaxBytes     int64 = 2 * 1024 * 1024
	defaultAttachmentMaxBytes int64 = 25 * 1024 * 1024
)

func NewRouter(service *app.Service, projectEvents ws.ProjectEventBus, options ...RouterOptions) *gin.Engine {
	routerOptions := RouterOptions{}
	if len(options) > 0 {
		routerOptions = options[0]
	}
	logger := routerOptions.Logger
	if logger == nil {
		logger = slog.Default()
	}
	avatarMaxBytes := routerOptions.AvatarMaxBytes
	if avatarMaxBytes <= 0 {
		avatarMaxBytes = defaultAvatarMaxBytes
	}
	attachmentMaxBytes := routerOptions.AttachmentMaxBytes
	if attachmentMaxBytes <= 0 {
		attachmentMaxBytes = defaultAttachmentMaxBytes
	}
	rateLimit := routerOptions.RateLimit
	if rateLimit == nil {
		rateLimit = NewSlidingWindowRateLimiter(routerOptions.RateLimitRequests, routerOptions.RateLimitWindow).Handler()
	}
	exposeDocs := true
	if routerOptions.ExposeDocsSet {
		exposeDocs = routerOptions.ExposeDocs
	}
	server := &Server{
		service:            service,
		projectEvents:      projectEvents,
		rateLimit:          rateLimit,
		logger:             logger,
		upgrader:           newWebSocketUpgrader(routerOptions.CORSAllowedOrigins),
		avatarMaxBytes:     avatarMaxBytes,
		attachmentMaxBytes: attachmentMaxBytes,
	}

	router := gin.New()
	router.Use(requestLogger(logger))
	router.Use(recoveryLogger(logger))
	router.Use(newCORSMiddleware(routerOptions.CORSAllowedOrigins))
	server.registerPublicRoutes(router, exposeDocs)
	server.registerProtectedRoutes(router)

	return router
}
