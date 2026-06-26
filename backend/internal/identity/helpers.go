package identity

import (
	"bytes"
	"encoding/json"
	"fmt"
	"mime/multipart"
	"net/mail"
	"sort"
	"strings"
)

func normalizedStrings(values []string) []string {
	result := make([]string, 0, len(values))
	for _, value := range values {
		if normalized := strings.TrimSpace(value); normalized != "" {
			result = append(result, normalized)
		}
	}
	return result
}

func normalizedEmails(values []string) []string {
	result := make([]string, 0, len(values))
	for _, value := range values {
		if normalized := normalizeRequiredEmail(value); normalized != "" {
			result = append(result, normalized)
		}
	}
	return result
}

func stringSet(values []string) map[string]struct{} {
	if len(values) == 0 {
		return nil
	}
	result := make(map[string]struct{}, len(values))
	for _, value := range values {
		result[value] = struct{}{}
	}
	return result
}

func sortOrganizationMembershipsForPage(memberships []OrganizationMembership) {
	sort.Slice(memberships, func(leftIndex, rightIndex int) bool {
		left := memberships[leftIndex]
		right := memberships[rightIndex]
		leftEmail := normalizeRequiredEmail(left.Email)
		rightEmail := normalizeRequiredEmail(right.Email)
		if leftEmail != rightEmail {
			return leftEmail < rightEmail
		}
		return strings.TrimSpace(left.UserID) < strings.TrimSpace(right.UserID)
	})
}

func parseMetadata(raw json.RawMessage) map[string]any {
	if len(raw) == 0 {
		return map[string]any{}
	}
	var metadata map[string]any
	if err := json.Unmarshal(raw, &metadata); err != nil {
		return map[string]any{}
	}
	if metadata == nil {
		return map[string]any{}
	}
	return metadata
}

func joinName(first, last string) string {
	first = strings.TrimSpace(first)
	last = strings.TrimSpace(last)
	if first == "" {
		return last
	}
	if last == "" {
		return first
	}
	return first + " " + last
}

func normalizeUsername(username, userID, email string) string {
	trimmed := strings.TrimSpace(username)
	if trimmed != "" {
		return trimmed
	}
	if parsed, err := mail.ParseAddress(strings.TrimSpace(email)); err == nil {
		email = parsed.Address
	}
	email = strings.TrimSpace(strings.ToLower(email))
	if at := strings.Index(email, "@"); at > 0 {
		return sanitizeIdentifier(email[:at], userID)
	}
	return sanitizeIdentifier(strings.TrimSpace(userID), "user")
}

func normalizeRequiredEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func normalizeOptionalString(value *string) string {
	if value == nil {
		return ""
	}
	return strings.TrimSpace(*value)
}

func pointerValue(value *string) string {
	if value == nil {
		return ""
	}
	return strings.TrimSpace(*value)
}

func zeroPad(value int) string {
	return fmt.Sprintf("%06d", value)
}

func sanitizeIdentifier(value, fallback string) string {
	sanitized := strings.Map(func(r rune) rune {
		switch {
		case r >= 'a' && r <= 'z':
			return r
		case r >= 'A' && r <= 'Z':
			return r
		case r >= '0' && r <= '9':
			return r
		case r == '.', r == '-', r == '_':
			return r
		default:
			return '_'
		}
	}, strings.TrimSpace(value))
	sanitized = strings.Trim(sanitized, "._-")
	if sanitized == "" {
		return fallback
	}
	return sanitized
}

type bytesMultipartFile struct {
	*bytes.Reader
}

func (file *bytesMultipartFile) Close() error {
	return nil
}

func multipartFileFromBytes(payload []byte) multipart.File {
	return &bytesMultipartFile{Reader: bytes.NewReader(payload)}
}
