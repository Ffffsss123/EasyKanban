package httpapi

import (
	"github.com/gin-gonic/gin"
	"io"
	"kompleteflow/backend/openapi"
	"net/http"
)

func (s *Server) serveOpenAPI(c *gin.Context) {
	file, err := openapi.Files.Open(openapi.FileName)
	if err != nil {
		s.logger.ErrorContext(c.Request.Context(), "open openapi file", "error", err)
		c.Status(http.StatusInternalServerError)
		return
	}
	defer file.Close()
	c.Header("Content-Type", "application/json")
	_, _ = io.Copy(c.Writer, file)
}
func (s *Server) serveSwaggerUI(c *gin.Context) {
	c.Header("Content-Type", "text/html; charset=utf-8")
	c.String(http.StatusOK, `<!doctype html>
<html>
  <head>
    <title>KompleteFlow Swagger</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      window.ui = SwaggerUIBundle({ url: "/openapi.json", dom_id: "#swagger-ui" });
    </script>
  </body>
</html>`)
}
func (s *Server) serveScalar(c *gin.Context) {
	c.Header("Content-Type", "text/html; charset=utf-8")
	c.String(http.StatusOK, `<!doctype html>
<html>
  <head>
    <title>KompleteFlow Scalar</title>
    <meta charset="utf-8" />
  </head>
  <body>
    <script id="api-reference" data-url="/openapi.json"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>`)
}
