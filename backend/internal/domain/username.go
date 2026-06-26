package domain

import "strings"

func GeneratedUsernameCandidates(base, userID, email string) []string {
	primaryBase := NormalizeGeneratedUsernameBase(base, email)
	suffix := GeneratedUsernameSuffix(userID)
	primary := EnsureGeneratedUsernameBounds(primaryBase, suffix)
	fallback := AppendGeneratedUsernameSuffix(primaryBase, suffix)

	candidates := make([]string, 0, 2)
	if primary != "" {
		candidates = append(candidates, primary)
	}
	if fallback != "" && fallback != primary {
		candidates = append(candidates, fallback)
	}
	return candidates
}

func NormalizeGeneratedUsernameBase(base, email string) string {
	candidate := strings.TrimSpace(strings.ToLower(base))
	if strings.Contains(candidate, "@") {
		candidate = EmailLocalPart(candidate)
	}
	if candidate == "" {
		candidate = EmailLocalPart(email)
	}
	if candidate == "" {
		candidate = "user"
	}

	sanitized := strings.Map(func(r rune) rune {
		switch {
		case r >= 'a' && r <= 'z':
			return r
		case r >= '0' && r <= '9':
			return r
		case r == '-', r == '_':
			return r
		default:
			return '-'
		}
	}, candidate)
	sanitized = strings.Trim(sanitized, "-_")
	sanitized = strings.Join(strings.FieldsFunc(sanitized, func(r rune) bool {
		return r == '-' || r == '_'
	}), "-")
	if sanitized == "" {
		return "user"
	}
	return sanitized
}

func EnsureGeneratedUsernameBounds(base, suffix string) string {
	candidate := strings.TrimSpace(base)
	if candidate == "" {
		candidate = "user"
	}
	if len(candidate) > 64 {
		candidate = candidate[:64]
	}
	for len(candidate) < 4 {
		for _, char := range suffix {
			if len(candidate) >= 4 {
				break
			}
			candidate += string(char)
		}
		if suffix == "" {
			candidate += "user"
		}
	}
	if len(candidate) > 64 {
		candidate = candidate[:64]
	}
	return strings.Trim(candidate, "-_")
}

func AppendGeneratedUsernameSuffix(base, suffix string) string {
	candidateBase := strings.TrimSpace(base)
	if candidateBase == "" {
		candidateBase = "user"
	}
	if suffix == "" {
		suffix = "000000"
	}
	maxBaseLength := 64 - len(suffix) - 1
	if maxBaseLength < 1 {
		maxBaseLength = 1
	}
	if len(candidateBase) > maxBaseLength {
		candidateBase = candidateBase[:maxBaseLength]
	}
	candidateBase = strings.Trim(candidateBase, "-_")
	if candidateBase == "" {
		candidateBase = "user"
		if len(candidateBase) > maxBaseLength {
			candidateBase = candidateBase[:maxBaseLength]
		}
	}
	return candidateBase + "-" + suffix
}

func GeneratedUsernameSuffix(userID string) string {
	sanitized := strings.Map(func(r rune) rune {
		switch {
		case r >= 'a' && r <= 'z':
			return r
		case r >= 'A' && r <= 'Z':
			return r + ('a' - 'A')
		case r >= '0' && r <= '9':
			return r
		default:
			return -1
		}
	}, strings.TrimSpace(userID))
	if sanitized == "" {
		return "000000"
	}
	if len(sanitized) > 6 {
		sanitized = sanitized[len(sanitized)-6:]
	}
	for len(sanitized) < 6 {
		sanitized = "0" + sanitized
	}
	return sanitized
}
