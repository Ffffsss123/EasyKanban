package mailer

import "context"

type Message struct {
	From     string
	To       []string
	Subject  string
	TextBody string
}

type Sender interface {
	Send(context.Context, Message) error
}

type NoopSender struct{}

func (NoopSender) Send(context.Context, Message) error {
	return nil
}
