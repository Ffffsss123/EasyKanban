package httpapi

import (
	"errors"
	"io"
	"net/http"
	"strings"

	"kompleteflow/backend/internal/app"
	"kompleteflow/backend/internal/domain"

	"github.com/gin-gonic/gin"
)

var errPayloadTooLarge = errors.New("payload too large")

func (s *Server) abortError(c *gin.Context, err error) {
	status := http.StatusInternalServerError
	message := http.StatusText(status)
	switch {
	case errors.Is(err, errPayloadTooLarge):
		status = http.StatusRequestEntityTooLarge
		message = http.StatusText(status)
	case errors.Is(err, app.ErrBadRequest):
		status = http.StatusBadRequest
		message = err.Error()
	case errors.Is(err, app.ErrUnauthorized):
		status = http.StatusUnauthorized
		message = err.Error()
	case errors.Is(err, app.ErrForbidden):
		status = http.StatusForbidden
		message = err.Error()
	case errors.Is(err, app.ErrNotFound):
		status = http.StatusNotFound
		message = err.Error()
	case errors.Is(err, app.ErrConflict):
		status = http.StatusConflict
		message = err.Error()
	case errors.Is(err, app.ErrUnavailable):
		status = http.StatusServiceUnavailable
		message = http.StatusText(status)
	}
	_ = c.Error(err)
	if status >= http.StatusInternalServerError {
		s.logger.ErrorContext(c.Request.Context(), "request failed",
			"status", status,
			"path", requestPath(c),
			"error", err,
		)
	}
	c.AbortWithStatusJSON(status, gin.H{"error": message})
}

func currentUser(c *gin.Context) domain.User {
	return c.MustGet("user").(domain.User)
}

func currentActor(c *gin.Context) app.Actor {
	return c.MustGet("actor").(app.Actor)
}

func currentToken(c *gin.Context) string {
	return c.GetString("access_token")
}

func bearerToken(header string) string {
	const prefix = "Bearer "
	if !strings.HasPrefix(header, prefix) {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(header, prefix))
}

func parseInt64(value string) (int64, error) {
	var parsed int64
	for _, r := range strings.TrimSpace(value) {
		if r < '0' || r > '9' {
			return 0, errors.New("invalid integer")
		}
		parsed = (parsed * 10) + int64(r-'0')
	}
	return parsed, nil
}

func (s *Server) readUploadPayload(c *gin.Context, maxBytes int64) ([]byte, int64, error) {
	sizeHint := uploadSizeHint(c.GetHeader("X-KompleteFlow-File-Size"))
	if sizeHint > maxBytes {
		return nil, 0, errPayloadTooLarge
	}

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBytes)
	payload, err := io.ReadAll(c.Request.Body)
	if err != nil {
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			return nil, 0, errPayloadTooLarge
		}
		return nil, 0, err
	}

	if sizeHint <= 0 {
		sizeHint = int64(len(payload))
	}
	return payload, sizeHint, nil
}

func uploadSizeHint(rawValue string) int64 {
	if rawValue == "" {
		return 0
	}
	parsed, err := parseInt64(rawValue)
	if err != nil || parsed <= 0 {
		return 0
	}
	return parsed
}
