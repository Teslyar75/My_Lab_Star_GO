package config

import (
	"os"
	"strings"
	"time"
)

type Config struct {
	Port               string
	Env                string
	BaseURL            string
	FrontendURL        string
	CORSOrigins        []string
	DBDriver           string
	DatabaseURL        string
	SQLitePath         string
	WebDistDir         string
	JWTSecret          string
	JWTAccessTTL       time.Duration
	JWTRefreshTTL      time.Duration
	AdminEmails        map[string]struct{}
	MediaDir           string
	JamendoClientID    string
	GoogleClientID     string
	GoogleClientSecret string
	GoogleRedirectURL  string
	GitHubClientID     string
	GitHubClientSecret string
	GitHubRedirectURL  string
}

func Load() *Config {
	databaseURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	dbDriver := strings.ToLower(strings.TrimSpace(os.Getenv("DB_DRIVER")))
	if dbDriver == "" {
		if strings.HasPrefix(databaseURL, "postgres://") || strings.HasPrefix(databaseURL, "postgresql://") {
			dbDriver = "postgres"
		} else {
			dbDriver = "sqlite"
		}
	}

	cfg := &Config{
		Port:               getEnv("PORT", "8080"),
		Env:                getEnv("ENV", "development"),
		BaseURL:            strings.TrimRight(getEnv("BASE_URL", "http://localhost:8080"), "/"),
		FrontendURL:        strings.TrimRight(getEnv("FRONTEND_URL", "http://localhost:5173"), "/"),
		CORSOrigins:        splitCSV(getEnv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000,http://localhost:8081")),
		DBDriver:           dbDriver,
		DatabaseURL:        databaseURL,
		SQLitePath:         getEnv("SQLITE_PATH", "./data/my_lab_star.db"),
		WebDistDir:         strings.TrimSpace(os.Getenv("WEB_DIST_DIR")),
		JWTSecret:          getEnv("JWT_SECRET", "dev-secret-change-in-production"),
		JWTAccessTTL:       parseDuration(getEnv("JWT_ACCESS_TTL", "30m"), 30*time.Minute),
		JWTRefreshTTL:      parseDuration(getEnv("JWT_REFRESH_TTL", "168h"), 7*24*time.Hour),
		AdminEmails:        make(map[string]struct{}),
		MediaDir:           getEnv("MEDIA_DIR", "./media"),
		JamendoClientID:    getEnv("JAMENDO_CLIENT_ID", "8fcd3124"),
		GoogleClientID:     os.Getenv("GOOGLE_CLIENT_ID"),
		GoogleClientSecret: os.Getenv("GOOGLE_CLIENT_SECRET"),
		GoogleRedirectURL:  getEnv("GOOGLE_REDIRECT_URL", "http://localhost:8080/api/auth/google/callback"),
		GitHubClientID:     os.Getenv("GITHUB_CLIENT_ID"),
		GitHubClientSecret: os.Getenv("GITHUB_CLIENT_SECRET"),
		GitHubRedirectURL:  getEnv("GITHUB_REDIRECT_URL", "http://localhost:8080/api/auth/github/callback"),
	}

	for _, email := range splitCSV(os.Getenv("ADMIN_EMAILS")) {
		cfg.AdminEmails[strings.ToLower(email)] = struct{}{}
	}
	return cfg
}

func (c *Config) IsAdminEmail(email string) bool {
	_, ok := c.AdminEmails[strings.ToLower(strings.TrimSpace(email))]
	return ok
}

func getEnv(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func splitCSV(v string) []string {
	var out []string
	for _, part := range strings.Split(v, ",") {
		if s := strings.TrimSpace(part); s != "" {
			out = append(out, s)
		}
	}
	return out
}

func parseDuration(v string, fallback time.Duration) time.Duration {
	d, err := time.ParseDuration(v)
	if err != nil || d <= 0 {
		return fallback
	}
	return d
}
