package httpapi

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func (s *Server) registerPublicRoutes(router *gin.Engine, exposeDocs bool) {
	router.GET("/healthz", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	if exposeDocs {
		router.GET("/openapi.json", s.serveOpenAPI)
		router.GET("/docs/swagger", s.serveSwaggerUI)
		router.GET("/docs/scalar", s.serveScalar)
	}

	router.GET("/shares/project/:token", s.rateLimit, s.projectShare)
	router.GET("/shares/project/:token/ws", s.rateLimit, s.projectShareSocket)
}

func (s *Server) registerProtectedRoutes(router *gin.Engine) {
	authorized := router.Group("/")
	authorized.Use(s.rateLimit)
	authorized.Use(s.authMiddleware())

	s.registerAuthRoutes(authorized)
	s.registerNotificationRoutes(authorized)
	s.registerCompanyRoutes(authorized)
	s.registerProjectRoutes(authorized)
	s.registerReportRoutes(authorized)
	s.registerSocketRoutes(authorized)
}

func (s *Server) registerAuthRoutes(router *gin.RouterGroup) {
	auth := router.Group("/auth")
	auth.GET("/bootstrap", s.bootstrapSession)
	auth.PATCH("/me", s.updateProfile)
	auth.PUT("/me/avatar", s.uploadAvatar)
	auth.DELETE("/me/avatar", s.removeAvatar)
}

func (s *Server) registerNotificationRoutes(router *gin.RouterGroup) {
	notifications := router.Group("/notifications")
	notifications.GET("/preferences", s.notificationPreferences)
	notifications.PATCH("/preferences", s.updateNotificationPreferences)
	notifications.POST("/push-tokens", s.registerPushToken)
	notifications.DELETE("/push-tokens", s.unregisterPushToken)
	notifications.POST("/digest", s.sendDigest)
}

func (s *Server) registerCompanyRoutes(router *gin.RouterGroup) {
	companies := router.Group("/companies")
	companies.GET("", s.listCompanies)
	companies.POST("", s.createCompany)
	companies.GET("/:id/members", s.listCompanyMembers)
	companies.PATCH("/:id/members/:userID", s.updateCompanyMemberRole)
	companies.POST("/:id/invitations", s.createCompanyInvitation)
	companies.POST("/:id/invitations/bulk", s.createCompanyInvitationsBulk)
	companies.GET("/:id/shares/mine", s.listMyProjectShares)
	companies.DELETE("/:id/shares/:shareID", s.revokeProjectShare)
}

func (s *Server) registerProjectRoutes(router *gin.RouterGroup) {
	projects := router.Group("/projects")
	projects.GET("", s.listProjects)
	projects.POST("", s.createProject)
	projects.GET("/:id", s.projectSnapshot)
	projects.PATCH("/:id", s.updateProject)
	projects.DELETE("/:id", s.deleteProject)
	projects.GET("/:id/company-members", s.listProjectCompanyMembers)
	projects.POST("/:id/members", s.addProjectMember)
	projects.PATCH("/:id/members/:userID", s.updateProjectMemberRole)
	projects.DELETE("/:id/members/:userID", s.removeProjectMember)
	projects.POST("/:id/invitations", s.createProjectInvitation)
	projects.GET("/:id/stages", s.stages)
	projects.PATCH("/:id/stages", s.updateStages)
	projects.POST("/:id/items", s.createItem)
	projects.PATCH("/:id/items/:itemID", s.updateItem)
	projects.DELETE("/:id/items/:itemID", s.deleteItem)
	projects.POST("/:id/items/:itemID/duplicate", s.duplicateItem)
	projects.POST("/:id/items/:itemID/move", s.moveItem)
	projects.POST("/:id/items/:itemID/attachments", s.uploadAttachment)
	projects.DELETE("/:id/items/:itemID/attachments/:attachmentID", s.deleteAttachment)
	projects.POST("/:id/items/:itemID/comments", s.addComment)
	projects.POST("/:id/shares/project", s.createProjectShare)
}

func (s *Server) registerReportRoutes(router gin.IRoutes) {
	router.GET("/audit", s.audit)
	router.GET("/operations", s.operations)
	router.GET("/reports", s.report)
}

func (s *Server) registerSocketRoutes(router *gin.RouterGroup) {
	ws := router.Group("/ws")
	ws.GET("/projects/:id", s.projectSocket)
}
