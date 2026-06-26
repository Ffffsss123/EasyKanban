package httpapi

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func (s *Server) authMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		token := bearerToken(c.GetHeader("Authorization"))
		if token == "" {
			token = c.Query("access_token")
		}
		actor, err := s.service.AuthenticateCached(c.Request.Context(), token)
		if err != nil {
			s.abortError(c, err)
			return
		}
		c.Set("access_token", token)
		c.Set("actor", actor)
		c.Set("user", actor.User)
		c.Next()
	}
}

func (s *Server) bootstrapSession(c *gin.Context) {
	bootstrap, err := s.service.BootstrapSessionForActor(currentActor(c))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, bootstrap)
}
