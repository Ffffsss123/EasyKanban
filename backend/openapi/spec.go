package openapi

import "embed"

const FileName = "openapi.json"

//go:embed openapi.json
var Files embed.FS
