package httpapi

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

var (
	defaultCORSAllowedMethods = []string{
		http.MethodGet,
		http.MethodPost,
		http.MethodPatch,
		http.MethodDelete,
		http.MethodOptions,
	}
	defaultCORSAllowedHeaders = []string{
		"Accept",
		"Authorization",
		"Content-Type",
		"Origin",
		"X-Requested-With",
		"X-KompleteFlow-File-Name",
		"X-KompleteFlow-File-Size",
		"X-KompleteFlow-Attachment-Source",
	}
	defaultCORSExposedHeaders = []string{
		"Content-Disposition",
		"Content-Length",
	}
)

func newCORSMiddleware(allowedOrigins []string) gin.HandlerFunc {
	normalizedOrigins := normalizeAllowedOrigins(allowedOrigins)
	allowAllOrigins := len(normalizedOrigins) == 1 && normalizedOrigins[0] == "*"
	allowedOriginSet := make(map[string]struct{}, len(normalizedOrigins))
	for _, origin := range normalizedOrigins {
		allowedOriginSet[origin] = struct{}{}
	}

	allowedMethodsValue := strings.Join(defaultCORSAllowedMethods, ", ")
	allowedHeadersValue := strings.Join(defaultCORSAllowedHeaders, ", ")
	exposedHeadersValue := strings.Join(defaultCORSExposedHeaders, ", ")

	return func(c *gin.Context) {
		origin := strings.TrimSpace(c.GetHeader("Origin"))
		if origin == "" {
			c.Next()
			return
		}

		if allowAllOrigins {
			c.Header("Access-Control-Allow-Origin", "*")
		} else {
			if _, ok := allowedOriginSet[origin]; !ok {
				if c.Request.Method == http.MethodOptions {
					c.AbortWithStatus(http.StatusForbidden)
					return
				}
				c.Next()
				return
			}
			appendVaryHeader(c.Writer.Header(), "Origin")
			c.Header("Access-Control-Allow-Origin", origin)
		}

		appendVaryHeader(c.Writer.Header(), "Access-Control-Request-Method")
		appendVaryHeader(c.Writer.Header(), "Access-Control-Request-Headers")
		c.Header("Access-Control-Allow-Methods", allowedMethodsValue)
		c.Header("Access-Control-Allow-Headers", allowedHeadersValue)
		c.Header("Access-Control-Expose-Headers", exposedHeadersValue)
		c.Header("Access-Control-Max-Age", "86400")

		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}

func normalizeAllowedOrigins(origins []string) []string {
	if len(origins) == 0 {
		return []string{"*"}
	}
	result := make([]string, 0, len(origins))
	for _, origin := range origins {
		trimmed := strings.TrimSpace(origin)
		if trimmed == "" {
			continue
		}
		if trimmed == "*" {
			return []string{"*"}
		}
		result = append(result, trimmed)
	}
	if len(result) == 0 {
		return []string{"*"}
	}
	return result
}

func appendVaryHeader(headers http.Header, value string) {
	existing := headers.Values("Vary")
	for _, item := range existing {
		for _, part := range strings.Split(item, ",") {
			if strings.EqualFold(strings.TrimSpace(part), value) {
				return
			}
		}
	}
	headers.Add("Vary", value)
}
