package httpapi

import (
	"github.com/gin-gonic/gin"
	"kompleteflow/backend/internal/app"
	"net/http"
	"strings"
)

func (s *Server) updateProfile(c *gin.Context) {
	var input app.UpdateProfileInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	user, err := s.service.UpdateProfileForActor(c.Request.Context(), currentActor(c), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, user)
}
func (s *Server) uploadAvatar(c *gin.Context) {
	fileName := strings.TrimSpace(c.GetHeader("X-KompleteFlow-File-Name"))
	if fileName == "" {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	payload, sizeBytes, err := s.readUploadPayload(c, s.avatarMaxBytes)
	if err != nil {
		s.abortError(c, err)
		return
	}
	user, err := s.service.UploadAvatarForActor(c.Request.Context(), currentActor(c), app.UploadAvatarInput{
		FileName:    fileName,
		ContentType: c.GetHeader("Content-Type"),
		SizeBytes:   sizeBytes,
		Data:        payload,
	})
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, user)
}
func (s *Server) removeAvatar(c *gin.Context) {
	user, err := s.service.RemoveAvatarForActor(c.Request.Context(), currentActor(c))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, user)
}
func (s *Server) notificationPreferences(c *gin.Context) {
	preferences, err := s.service.NotificationPreferences(currentUser(c).ID)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, preferences)
}
func (s *Server) updateNotificationPreferences(c *gin.Context) {
	var input app.NotificationPreferencesInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	preferences, err := s.service.UpdateNotificationPreferences(currentUser(c).ID, input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, preferences)
}

func (s *Server) registerPushToken(c *gin.Context) {
	var input app.PushTokenRegistrationInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	if err := s.service.RegisterPushToken(currentUser(c).ID, input); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) unregisterPushToken(c *gin.Context) {
	var input app.PushTokenUnregistrationInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	if err := s.service.UnregisterPushToken(currentUser(c).ID, input); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}
