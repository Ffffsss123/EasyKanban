package push

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
)

const (
	expoPushEndpoint = "https://exp.host/--/api/v2/push/send"
	expoPushBatchMax = 100
)

type ExpoSender struct {
	client      *http.Client
	accessToken string
	endpoint    string
}

type Option func(*ExpoSender)

func NewExpoSender(accessToken string, options ...Option) *ExpoSender {
	sender := &ExpoSender{
		client: &http.Client{
			Timeout: 10 * time.Second,
		},
		accessToken: strings.TrimSpace(accessToken),
		endpoint:    expoPushEndpoint,
	}
	for _, option := range options {
		option(sender)
	}
	return sender
}

func WithHTTPClient(client *http.Client) Option {
	return func(sender *ExpoSender) {
		if client != nil {
			sender.client = client
		}
	}
}

func WithEndpoint(endpoint string) Option {
	return func(sender *ExpoSender) {
		if strings.TrimSpace(endpoint) != "" {
			sender.endpoint = strings.TrimSpace(endpoint)
		}
	}
}

func (sender *ExpoSender) Send(ctx context.Context, messages []Message) ([]Ticket, error) {
	if len(messages) == 0 {
		return nil, nil
	}
	tickets := make([]Ticket, 0, len(messages))
	for start := 0; start < len(messages); start += expoPushBatchMax {
		end := start + expoPushBatchMax
		if end > len(messages) {
			end = len(messages)
		}
		batchTickets, err := sender.sendBatch(ctx, messages[start:end])
		if err != nil {
			return tickets, err
		}
		tickets = append(tickets, batchTickets...)
	}
	return tickets, nil
}

func (sender *ExpoSender) sendBatch(ctx context.Context, messages []Message) ([]Ticket, error) {
	payload, err := json.Marshal(messages)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, sender.endpoint, bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Content-Type", "application/json")
	if sender.accessToken != "" {
		req.Header.Set("Authorization", "Bearer "+sender.accessToken)
	}

	res, err := sender.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()

	if res.StatusCode < http.StatusOK || res.StatusCode >= http.StatusMultipleChoices {
		return nil, fmt.Errorf("expo push status %d", res.StatusCode)
	}

	var response struct {
		Data []struct {
			Status  string `json:"status"`
			ID      string `json:"id"`
			Message string `json:"message"`
			Details struct {
				Error string `json:"error"`
			} `json:"details"`
		} `json:"data"`
		Errors []struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"errors"`
	}
	if err := json.NewDecoder(res.Body).Decode(&response); err != nil {
		return nil, err
	}
	if len(response.Errors) > 0 {
		return nil, fmt.Errorf("expo push error: %s", response.Errors[0].Message)
	}

	tickets := make([]Ticket, 0, len(response.Data))
	for index, data := range response.Data {
		token := ""
		if index < len(messages) {
			token = messages[index].To
		}
		tickets = append(tickets, Ticket{
			To:      token,
			Status:  data.Status,
			ID:      data.ID,
			Message: data.Message,
			Error:   data.Details.Error,
		})
	}
	return tickets, nil
}
