package mailer

import (
	"context"
	"errors"
	"testing"

	"github.com/resend/resend-go/v3"
)

type fakeResendEmails struct {
	request *resend.SendEmailRequest
	err     error
	calls   int
}

func (fake *fakeResendEmails) SendWithContext(_ context.Context, request *resend.SendEmailRequest) (*resend.SendEmailResponse, error) {
	fake.calls++
	fake.request = request
	if fake.err != nil {
		return nil, fake.err
	}
	return &resend.SendEmailResponse{Id: "email_123"}, nil
}

func TestResendSenderUsesFallbackFromAddress(t *testing.T) {
	fake := &fakeResendEmails{}
	sender := newResendSender(fake, "notify@example.com")

	err := sender.Send(context.Background(), Message{
		To:       []string{"member@example.com"},
		Subject:  "Subject",
		TextBody: "Body",
	})
	if err != nil {
		t.Fatalf("send returned error: %v", err)
	}
	if fake.calls != 1 {
		t.Fatalf("expected one send call, got %d", fake.calls)
	}
	if fake.request == nil {
		t.Fatal("expected resend request")
	}
	if fake.request.From != "notify@example.com" {
		t.Fatalf("unexpected from address: %q", fake.request.From)
	}
	if len(fake.request.To) != 1 || fake.request.To[0] != "member@example.com" {
		t.Fatalf("unexpected recipients: %v", fake.request.To)
	}
	if fake.request.Subject != "Subject" {
		t.Fatalf("unexpected subject: %q", fake.request.Subject)
	}
	if fake.request.Text != "Body" {
		t.Fatalf("unexpected text body: %q", fake.request.Text)
	}
}

func TestResendSenderSkipsWhenNotConfigured(t *testing.T) {
	fake := &fakeResendEmails{}

	if err := newResendSender(fake, "").Send(context.Background(), Message{
		To: []string{"member@example.com"},
	}); err != nil {
		t.Fatalf("expected nil error with blank from address, got %v", err)
	}
	if err := newResendSender(fake, "notify@example.com").Send(context.Background(), Message{}); err != nil {
		t.Fatalf("expected nil error with no recipients, got %v", err)
	}
	if fake.calls != 0 {
		t.Fatalf("expected no send calls, got %d", fake.calls)
	}
}

func TestResendSenderPropagatesProviderErrors(t *testing.T) {
	providerErr := errors.New("provider unavailable")
	fake := &fakeResendEmails{err: providerErr}
	sender := newResendSender(fake, "notify@example.com")

	err := sender.Send(context.Background(), Message{
		From:     "custom@example.com",
		To:       []string{"member@example.com"},
		Subject:  "Subject",
		TextBody: "Body",
	})
	if !errors.Is(err, providerErr) {
		t.Fatalf("expected provider error, got %v", err)
	}
	if fake.request == nil {
		t.Fatal("expected resend request")
	}
	if fake.request.From != "custom@example.com" {
		t.Fatalf("unexpected from address: %q", fake.request.From)
	}
}
