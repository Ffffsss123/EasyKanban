package richtext

import (
	"encoding/json"
	"strings"
)

func NormalizeDescription(descriptionJSON, descriptionText string) (string, string, bool) {
	trimmedJSON := strings.TrimSpace(descriptionJSON)
	trimmedText := strings.TrimSpace(descriptionText)

	if trimmedJSON == "" {
		if trimmedText == "" {
			return `{"type":"doc","content":[]}`, "", true
		}
		encoded, err := json.Marshal(map[string]any{
			"type": "doc",
			"content": []map[string]any{
				{
					"type": "paragraph",
					"content": []map[string]any{
						{
							"type": "text",
							"text": trimmedText,
						},
					},
				},
			},
		})
		if err != nil {
			return "", "", false
		}
		return string(encoded), trimmedText, true
	}

	var parsed any
	if err := json.Unmarshal([]byte(trimmedJSON), &parsed); err != nil {
		return "", "", false
	}
	normalizedJSON, err := json.Marshal(parsed)
	if err != nil {
		return "", "", false
	}
	if trimmedText == "" {
		trimmedText = strings.TrimSpace(extractText(parsed))
	}
	return string(normalizedJSON), trimmedText, true
}

func extractText(value any) string {
	switch typed := value.(type) {
	case map[string]any:
		if text, ok := typed["text"].(string); ok {
			return text
		}
		if content, ok := typed["content"].([]any); ok {
			parts := make([]string, 0, len(content))
			for _, child := range content {
				if text := strings.TrimSpace(extractText(child)); text != "" {
					parts = append(parts, text)
				}
			}
			return strings.Join(parts, "\n")
		}
	case []any:
		parts := make([]string, 0, len(typed))
		for _, child := range typed {
			if text := strings.TrimSpace(extractText(child)); text != "" {
				parts = append(parts, text)
			}
		}
		return strings.Join(parts, "\n")
	}
	return ""
}
