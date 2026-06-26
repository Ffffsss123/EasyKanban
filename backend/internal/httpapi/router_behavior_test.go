package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"

	"kompleteflow/backend/internal/app"
)

func TestAbortErrorRedactsInternalFailures(t *testing.T) {
	gin.SetMode(gin.TestMode)

	t.Run("keeps explicit 4xx messages", func(t *testing.T) {
		server := &Server{logger: discardLogger()}
		router := gin.New()
		router.GET("/bad-request", func(c *gin.Context) {
			server.abortError(c, fmt.Errorf("%w: invalid payload", app.ErrBadRequest))
		})

		req := httptest.NewRequest(http.MethodGet, "/bad-request", nil)
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)

		if res.Code != http.StatusBadRequest {
			t.Fatalf("status = %d body=%s", res.Code, res.Body.String())
		}
		if got := responseError(t, res); got != "bad request: invalid payload" {
			t.Fatalf("error = %q", got)
		}
	})

	t.Run("redacts 5xx messages", func(t *testing.T) {
		server := &Server{logger: discardLogger()}
		router := gin.New()
		router.GET("/internal", func(c *gin.Context) {
			server.abortError(c, errors.New("db credentials leaked"))
		})

		req := httptest.NewRequest(http.MethodGet, "/internal", nil)
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)

		if res.Code != http.StatusInternalServerError {
			t.Fatalf("status = %d body=%s", res.Code, res.Body.String())
		}
		if got := responseError(t, res); got != http.StatusText(http.StatusInternalServerError) {
			t.Fatalf("error = %q", got)
		}
	})
}

func TestUploadAvatarRejectsOversizedBody(t *testing.T) {
	gin.SetMode(gin.TestMode)

	server := &Server{
		logger:         discardLogger(),
		avatarMaxBytes: 8,
	}
	router := gin.New()
	router.PUT("/avatar", server.uploadAvatar)

	req := httptest.NewRequest(http.MethodPut, "/avatar", bytes.NewReader([]byte("123456789")))
	req.Header.Set("X-KompleteFlow-File-Name", "avatar.png")
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)

	if res.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d body=%s", res.Code, res.Body.String())
	}
	if got := responseError(t, res); got != http.StatusText(http.StatusRequestEntityTooLarge) {
		t.Fatalf("error = %q", got)
	}
}

func TestUploadAttachmentRejectsOversizedBody(t *testing.T) {
	gin.SetMode(gin.TestMode)

	server := &Server{
		logger:             discardLogger(),
		attachmentMaxBytes: 8,
	}
	router := gin.New()
	router.POST("/projects/:id/items/:itemID/attachments", server.uploadAttachment)

	req := httptest.NewRequest(http.MethodPost, "/projects/prj/items/itm/attachments", bytes.NewReader([]byte("123456789")))
	req.Header.Set("X-KompleteFlow-File-Name", "attachment.txt")
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)

	if res.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d body=%s", res.Code, res.Body.String())
	}
	if got := responseError(t, res); got != http.StatusText(http.StatusRequestEntityTooLarge) {
		t.Fatalf("error = %q", got)
	}
}

func TestStreamProjectSocketReturnsUnavailableWithoutHub(t *testing.T) {
	gin.SetMode(gin.TestMode)

	server := &Server{logger: discardLogger()}
	router := gin.New()
	router.GET("/ws", func(c *gin.Context) {
		server.streamProjectSocket(c, "prj_test")
	})

	req := httptest.NewRequest(http.MethodGet, "/ws", nil)
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)

	if res.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d body=%s", res.Code, res.Body.String())
	}
	if got := responseError(t, res); got != http.StatusText(http.StatusServiceUnavailable) {
		t.Fatalf("error = %q", got)
	}
}

func TestNewWebSocketUpgraderUsesExplicitOriginAllowlist(t *testing.T) {
	upgrader := newWebSocketUpgrader([]string{"https://allowed.example"})
	if upgrader.CheckOrigin == nil {
		t.Fatal("expected explicit check origin function")
	}

	allowedReq := httptest.NewRequest(http.MethodGet, "/ws", nil)
	allowedReq.Header.Set("Origin", "https://allowed.example")
	if !upgrader.CheckOrigin(allowedReq) {
		t.Fatal("expected allowed origin to pass")
	}

	noOriginReq := httptest.NewRequest(http.MethodGet, "/ws", nil)
	if !upgrader.CheckOrigin(noOriginReq) {
		t.Fatal("expected requests without origin to pass")
	}

	deniedReq := httptest.NewRequest(http.MethodGet, "/ws", nil)
	deniedReq.Header.Set("Origin", "https://evil.example")
	if upgrader.CheckOrigin(deniedReq) {
		t.Fatal("expected mismatched origin to fail")
	}
}

func discardLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

func responseError(t *testing.T, res *httptest.ResponseRecorder) string {
	t.Helper()

	var payload struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &payload); err != nil {
		t.Fatalf("unmarshal error response: %v", err)
	}
	return payload.Error
}
