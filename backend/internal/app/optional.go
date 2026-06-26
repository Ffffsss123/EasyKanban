package app

import (
	"bytes"
	"encoding/json"
	"time"
)

type OptionalString struct {
	Set   bool
	Value *string
}

func (field *OptionalString) UnmarshalJSON(data []byte) error {
	field.Set = true
	if bytes.Equal(bytes.TrimSpace(data), []byte("null")) {
		field.Value = nil
		return nil
	}

	var value string
	if err := json.Unmarshal(data, &value); err != nil {
		return err
	}
	field.Value = &value
	return nil
}

type OptionalTime struct {
	Set   bool
	Value *time.Time
}

func (field *OptionalTime) UnmarshalJSON(data []byte) error {
	field.Set = true
	if bytes.Equal(bytes.TrimSpace(data), []byte("null")) {
		field.Value = nil
		return nil
	}

	var value time.Time
	if err := json.Unmarshal(data, &value); err != nil {
		return err
	}
	field.Value = &value
	return nil
}

type OptionalBool struct {
	Set   bool
	Value *bool
}

func (field *OptionalBool) UnmarshalJSON(data []byte) error {
	field.Set = true
	if bytes.Equal(bytes.TrimSpace(data), []byte("null")) {
		field.Value = nil
		return nil
	}

	var value bool
	if err := json.Unmarshal(data, &value); err != nil {
		return err
	}
	field.Value = &value
	return nil
}

type OptionalInt struct {
	Set   bool
	Value *int
}

func (field *OptionalInt) UnmarshalJSON(data []byte) error {
	field.Set = true
	if bytes.Equal(bytes.TrimSpace(data), []byte("null")) {
		field.Value = nil
		return nil
	}

	var value int
	if err := json.Unmarshal(data, &value); err != nil {
		return err
	}
	field.Value = &value
	return nil
}

type OptionalStringSlice struct {
	Set   bool
	Value []string
}

func (field *OptionalStringSlice) UnmarshalJSON(data []byte) error {
	field.Set = true
	if bytes.Equal(bytes.TrimSpace(data), []byte("null")) {
		field.Value = []string{}
		return nil
	}

	var value []string
	if err := json.Unmarshal(data, &value); err != nil {
		return err
	}
	field.Value = value
	return nil
}
