package token

import (
	"crypto/rand"
	"encoding/base64"
	"strings"
)

func NewPrefixed(prefix string) (string, error) {
	buf := make([]byte, 24)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return prefix + "_" + strings.TrimRight(base64.RawURLEncoding.EncodeToString(buf), "="), nil
}
