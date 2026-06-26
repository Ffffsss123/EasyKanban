package httpapi

import (
	"net/http"
	"strings"
	"time"

	"kompleteflow/backend/internal/app"
	"kompleteflow/backend/internal/ws"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
)

const (
	websocketWriteWait       = 10 * time.Second
	websocketPongWait        = 60 * time.Second
	websocketPingPeriod      = (websocketPongWait * 9) / 10
	websocketMaxMessageBytes = 512
)

func (s *Server) projectShareSocket(c *gin.Context) {
	projectID, err := s.service.ProjectShareProjectID(c.Param("token"))
	if err != nil {
		s.abortError(c, err)
		return
	}
	s.streamProjectSocket(c, projectID)
}

func (s *Server) projectSocket(c *gin.Context) {
	actor := currentActor(c)
	projectID := c.Param("id")
	if _, err := s.service.ProjectSnapshotForActor(actor, projectID); err != nil {
		s.abortError(c, err)
		return
	}
	s.streamProjectSocket(c, projectID)
}

func (s *Server) streamProjectSocket(c *gin.Context, projectID string) {
	if s.projectEvents == nil {
		s.abortError(c, app.ErrUnavailable)
		return
	}

	conn, err := s.upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		return
	}
	defer conn.Close()

	conn.SetReadLimit(websocketMaxMessageBytes)
	_ = conn.SetReadDeadline(time.Now().Add(websocketPongWait))
	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(websocketPongWait))
	})

	subscriber := s.projectEvents.Subscribe(projectID)
	defer s.projectEvents.Unsubscribe(projectID, subscriber)

	// clientClosed signals when the client disconnects. We run a background reader
	// that continuously calls ReadMessage() to keep the read loop active, allowing
	// the websocket to properly handle control frames (close/pong) and enforce read
	// deadlines. Since this is a server->client-only stream, we discard all client
	// message payloads and only care about read errors (which indicate disconnect).
	clientClosed := make(chan struct{})
	go func() {
		defer close(clientClosed)
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	}()

	pingTicker := time.NewTicker(websocketPingPeriod)
	defer pingTicker.Stop()

	for {
		select {
		case event, ok := <-subscriber.Events:
			if !ok {
				return
			}
			if err := writeProjectSocketJSON(conn, event); err != nil {
				return
			}
		case <-clientClosed:
			return
		case <-pingTicker.C:
			if err := conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(websocketWriteWait)); err != nil {
				return
			}
		}
	}
}

func writeProjectSocketJSON(conn *websocket.Conn, event ws.Event) error {
	if err := conn.SetWriteDeadline(time.Now().Add(websocketWriteWait)); err != nil {
		return err
	}
	return conn.WriteJSON(event)
}

func newWebSocketUpgrader(allowedOrigins []string) websocket.Upgrader {
	normalizedOrigins := normalizeAllowedOrigins(allowedOrigins)
	if len(normalizedOrigins) == 1 && normalizedOrigins[0] == "*" {
		return websocket.Upgrader{}
	}

	allowedOriginSet := make(map[string]struct{}, len(normalizedOrigins))
	for _, origin := range normalizedOrigins {
		allowedOriginSet[origin] = struct{}{}
	}

	return websocket.Upgrader{
		CheckOrigin: func(r *http.Request) bool {
			origin := strings.TrimSpace(r.Header.Get("Origin"))
			if origin == "" {
				return true
			}
			_, ok := allowedOriginSet[origin]
			return ok
		},
	}
}
