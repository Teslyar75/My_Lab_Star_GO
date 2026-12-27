package migrations

import "embed"

// FS embeds all SQL migrations so the API binary can apply them automatically on startup.
//
//go:embed *.sql
var FS embed.FS
