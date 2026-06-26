package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"

	"kompleteflow/backend/internal/app"
)

func TestOpenAPISpecIncludesProfileAttachmentAndNotificationEndpoints(t *testing.T) {
	gin.SetMode(gin.TestMode)

	router := newSmokeRouter(t)
	req := httptest.NewRequest(http.MethodGet, "/openapi.json", nil)
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)
	if res.Code != http.StatusOK {
		t.Fatalf("openapi status = %d body=%s", res.Code, res.Body.String())
	}

	var payload map[string]any
	if err := json.Unmarshal(res.Body.Bytes(), &payload); err != nil {
		t.Fatalf("unmarshal openapi: %v", err)
	}

	paths, ok := payload["paths"].(map[string]any)
	if !ok {
		t.Fatalf("missing paths object: %#v", payload["paths"])
	}
	if _, ok := paths["/notifications/preferences"]; !ok {
		t.Fatalf("missing notification preferences path")
	}
	if _, ok := paths["/notifications/digest"]; !ok {
		t.Fatalf("missing digest delivery path")
	}
	if _, ok := paths["/notifications/push-tokens"]; !ok {
		t.Fatalf("missing push token path")
	}
	if _, ok := paths["/operations"]; !ok {
		t.Fatalf("missing operations path")
	}
	authMePath, ok := paths["/auth/me"].(map[string]any)
	if !ok {
		t.Fatalf("missing auth me profile mutation path")
	}
	if _, ok := authMePath["get"]; ok {
		t.Fatalf("unexpected legacy auth me read method")
	}
	if _, ok := authMePath["patch"]; !ok {
		t.Fatalf("missing auth me profile patch method")
	}
	if _, ok := paths["/auth/bootstrap"]; !ok {
		t.Fatalf("missing auth bootstrap path")
	}
	if _, ok := paths["/auth/register"]; ok {
		t.Fatalf("unexpected legacy auth register path")
	}
	if _, ok := paths["/auth/login"]; ok {
		t.Fatalf("unexpected legacy auth login path")
	}
	if _, ok := paths["/auth/refresh"]; ok {
		t.Fatalf("unexpected legacy auth refresh path")
	}
	if _, ok := paths["/auth/me/avatar"]; !ok {
		t.Fatalf("missing auth me avatar path")
	}
	if _, ok := paths["/projects/{id}/items/{itemID}/attachments"]; !ok {
		t.Fatalf("missing attachment upload path")
	}
	if _, ok := paths["/audit"]; !ok {
		t.Fatalf("missing audit path")
	}
	if _, ok := paths["/exports/projects/{id}"]; ok {
		t.Fatalf("unexpected legacy project export path")
	}
}

func TestProjectExportEndpointRemoved(t *testing.T) {
	gin.SetMode(gin.TestMode)

	router := newSmokeRouter(t)
	req := httptest.NewRequest(http.MethodGet, "/exports/projects/prj_missing", nil)
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)
	if res.Code != http.StatusNotFound {
		t.Fatalf("expected export endpoint to be removed, got status %d", res.Code)
	}
}

func TestProtectedRoutesRemainRegisteredWithoutUsingStorage(t *testing.T) {
	gin.SetMode(gin.TestMode)

	router := newSmokeRouter(t)
	for _, testCase := range []struct {
		method string
		path   string
	}{
		{method: http.MethodGet, path: "/projects/prj_test"},
		{method: http.MethodGet, path: "/auth/bootstrap"},
		{method: http.MethodPatch, path: "/projects/prj_test/members/usr_test"},
		{method: http.MethodPost, path: "/companies/org_test/invitations/bulk"},
	} {
		req := httptest.NewRequest(testCase.method, testCase.path, nil)
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != http.StatusUnauthorized {
			t.Fatalf(
				"expected protected route %s %s to stay registered, got status %d",
				testCase.method,
				testCase.path,
				res.Code,
			)
		}
	}
}

func newSmokeRouter(t *testing.T) *gin.Engine {
	t.Helper()
	return NewRouter(app.NewService(nil, nil), nil)
}
