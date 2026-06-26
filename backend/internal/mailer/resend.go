package mailer

import (
	"context"
	"strings"

	"github.com/resend/resend-go/v3"
)

type resendEmailService interface {
	SendWithContext(context.Context, *resend.SendEmailRequest) (*resend.SendEmailResponse, error)
}

type ResendSender struct {
	emails      resendEmailService
	fromAddress string
}

func NewResendSender(apiKey, fromAddress string) *ResendSender {
	client := resend.NewClient(strings.TrimSpace(apiKey))
	return newResendSender(client.Emails, fromAddress)
}

func newResendSender(emails resendEmailService, fromAddress string) *ResendSender {
	return &ResendSender{
		emails:      emails,
		fromAddress: strings.TrimSpace(fromAddress),
	}
}

func (sender *ResendSender) Send(ctx context.Context, message Message) error {
	if sender.emails == nil || sender.fromAddress == "" || len(message.To) == 0 {
		return nil
	}

	_, err := sender.emails.SendWithContext(ctx, &resend.SendEmailRequest{
		From:    fallbackString(message.From, sender.fromAddress),
		To:      append([]string(nil), message.To...),
		Subject: message.Subject,
		Text:    message.TextBody,
	})
	return err
}

func fallbackString(value, fallback string) string {
	if strings.TrimSpace(value) == "" {
		return fallback
	}
	return value
}
