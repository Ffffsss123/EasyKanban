package domain

import "time"

type User struct {
	ID                  string    `json:"id"`
	Username            string    `json:"username"`
	DisplayName         *string   `json:"display_name,omitempty"`
	Email               string    `json:"email"`
	AvatarStoragePath   string    `json:"-"`
	AvatarStorageBucket string    `json:"-"`
	AvatarURL           *string   `json:"avatar_url,omitempty"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}
