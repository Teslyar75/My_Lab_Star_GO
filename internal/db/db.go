package db

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"github.com/Teslyar75/My_Lab_Star_GO/migrations"
	"github.com/jackc/pgx/v5/pgconn"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	_ "modernc.org/sqlite"
)

const (
	DriverSQLite   = "sqlite"
	DriverPostgres = "postgres"
)

// DB wraps *sql.DB and transparently rebinds '?' placeholders to '$1, $2, ...' for PostgreSQL.
type DB struct {
	SQL    *sql.DB
	driver string
}

// Tx wraps *sql.Tx with automatic placeholder rebinding.
type Tx struct {
	*sql.Tx
	driver string
}

func Connect(ctx context.Context, cfg *config.Config) (*DB, error) {
	switch cfg.DBDriver {
	case DriverPostgres:
		if cfg.DatabaseURL == "" {
			return nil, fmt.Errorf("DATABASE_URL is required when DB_DRIVER=postgres")
		}
		sqlDB, err := sql.Open("pgx", cfg.DatabaseURL)
		if err != nil {
			return nil, fmt.Errorf("open postgres: %w", err)
		}
		sqlDB.SetMaxOpenConns(20)
		sqlDB.SetMaxIdleConns(4)
		sqlDB.SetConnMaxLifetime(30 * time.Minute)
		if err := sqlDB.PingContext(ctx); err != nil {
			sqlDB.Close()
			return nil, fmt.Errorf("ping postgres: %w", err)
		}
		return &DB{SQL: sqlDB, driver: DriverPostgres}, nil

	case DriverSQLite:
		path := cfg.SQLitePath
		if path == "" {
			path = "./data/my_lab_star.db"
		}
		dsn := path
		if path != ":memory:" && !strings.HasPrefix(path, "file:") {
			if dir := filepath.Dir(path); dir != "" && dir != "." {
				if err := os.MkdirAll(dir, 0o755); err != nil {
					return nil, fmt.Errorf("create sqlite dir: %w", err)
				}
			}
			dsn = "file:" + filepath.ToSlash(path) + "?_pragma=journal_mode(WAL)&_pragma=foreign_keys(ON)&_pragma=busy_timeout(5000)"
		} else if path == ":memory:" {
			dsn = "file::memory:?cache=shared&_pragma=foreign_keys(ON)&_pragma=busy_timeout(5000)"
		}
		sqlDB, err := sql.Open("sqlite", dsn)
		if err != nil {
			return nil, fmt.Errorf("open sqlite: %w", err)
		}
		// SQLite allows one writer at a time; capping to 1 open connection avoids SQLITE_BUSY under load.
		sqlDB.SetMaxOpenConns(1)
		sqlDB.SetMaxIdleConns(1)
		if err := sqlDB.PingContext(ctx); err != nil {
			sqlDB.Close()
			return nil, fmt.Errorf("ping sqlite: %w", err)
		}
		if _, err := sqlDB.ExecContext(ctx, "PRAGMA foreign_keys = ON;"); err != nil {
			sqlDB.Close()
			return nil, fmt.Errorf("enable sqlite foreign_keys: %w", err)
		}
		if path != ":memory:" {
			_, _ = sqlDB.ExecContext(ctx, "PRAGMA journal_mode = WAL;")
		}
		return &DB{SQL: sqlDB, driver: DriverSQLite}, nil

	default:
		return nil, fmt.Errorf("unsupported DB_DRIVER: %q (expected sqlite or postgres)", cfg.DBDriver)
	}
}

func (d *DB) Close() error {
	return d.SQL.Close()
}

func (d *DB) Driver() string {
	return d.driver
}

func (d *DB) Rebind(query string) string {
	return rebind(d.driver, query)
}

func (d *DB) ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error) {
	return d.SQL.ExecContext(ctx, rebind(d.driver, query), args...)
}

func (d *DB) QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error) {
	return d.SQL.QueryContext(ctx, rebind(d.driver, query), args...)
}

func (d *DB) QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row {
	return d.SQL.QueryRowContext(ctx, rebind(d.driver, query), args...)
}

func (d *DB) BeginTx(ctx context.Context) (*Tx, error) {
	tx, err := d.SQL.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	return &Tx{Tx: tx, driver: d.driver}, nil
}

func (t *Tx) ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error) {
	return t.Tx.ExecContext(ctx, rebind(t.driver, query), args...)
}

func (t *Tx) QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error) {
	return t.Tx.QueryContext(ctx, rebind(t.driver, query), args...)
}

func (t *Tx) QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row {
	return t.Tx.QueryRowContext(ctx, rebind(t.driver, query), args...)
}

func Migrate(ctx context.Context, database *DB) error {
	switch database.driver {
	case DriverPostgres:
		goose.SetBaseFS(migrations.PostgresFS)
		if err := goose.SetDialect("postgres"); err != nil {
			return fmt.Errorf("set goose dialect postgres: %w", err)
		}
		if err := goose.UpContext(ctx, database.SQL, "postgres"); err != nil {
			return fmt.Errorf("run postgres migrations: %w", err)
		}
	case DriverSQLite:
		goose.SetBaseFS(migrations.SQLiteFS)
		if err := goose.SetDialect("sqlite3"); err != nil {
			return fmt.Errorf("set goose dialect sqlite3: %w", err)
		}
		if err := goose.UpContext(ctx, database.SQL, "sqlite"); err != nil {
			return fmt.Errorf("run sqlite migrations: %w", err)
		}
	default:
		return fmt.Errorf("unsupported driver for migrations: %s", database.driver)
	}
	return nil
}

// IsUniqueViolation detects duplicate key errors across both PostgreSQL and SQLite.
func IsUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return true
	}
	msg := err.Error()
	return strings.Contains(msg, "UNIQUE constraint failed") || strings.Contains(msg, "constraint failed: UNIQUE")
}

// rebind converts '?' placeholders into '$1, $2, ...' for PostgreSQL while skipping single-quoted literals.
func rebind(driver, query string) string {
	if driver != DriverPostgres {
		return query
	}
	var b strings.Builder
	b.Grow(len(query) + 16)
	inSingle := false
	idx := 1
	for i := 0; i < len(query); i++ {
		ch := query[i]
		if ch == '\'' {
			inSingle = !inSingle
			b.WriteByte(ch)
			continue
		}
		if ch == '?' && !inSingle {
			b.WriteByte('$')
			b.WriteString(strconv.Itoa(idx))
			idx++
			continue
		}
		b.WriteByte(ch)
	}
	return b.String()
}
