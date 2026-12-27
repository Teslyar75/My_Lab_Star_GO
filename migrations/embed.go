package migrations

import "embed"

// PostgresFS embeds PostgreSQL SQL migrations.
//
//go:embed postgres/*.sql
var PostgresFS embed.FS

// SQLiteFS embeds SQLite SQL migrations.
//
//go:embed sqlite/*.sql
var SQLiteFS embed.FS
