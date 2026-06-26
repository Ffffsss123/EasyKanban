package push

import "context"

type Message struct {
	To        string            `json:"to"`
	Title     string            `json:"title"`
	Body      string            `json:"body"`
	Data      map[string]string `json:"data,omitempty"`
	Sound     string            `json:"sound,omitempty"`
	Priority  string            `json:"priority,omitempty"`
	ChannelID string            `json:"channelId,omitempty"`
}

type Ticket struct {
	To      string
	Status  string
	ID      string
	Message string
	Error   string
}

func (ticket Ticket) DeviceNotRegistered() bool {
	return ticket.Error == "DeviceNotRegistered"
}

type Sender interface {
	Send(context.Context, []Message) ([]Ticket, error)
}

type NoopSender struct{}

func (NoopSender) Send(context.Context, []Message) ([]Ticket, error) {
	return nil, nil
}
