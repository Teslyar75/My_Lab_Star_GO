package auth

import (
	"testing"
	"time"

	"github.com/Teslyar75/My_Lab_Star_GO/internal/config"
	"github.com/google/uuid"
)

func TestPasswordHashAndVerify(t *testing.T) {
	hash, err := HashPassword("secret123")
	if err != nil {
		t.Fatalf("HashPassword error: %v", err)
	}
	if !VerifyPassword(hash, "secret123") {
		t.Fatal("expected VerifyPassword to succeed for matching password")
	}
	if VerifyPassword(hash, "wrongpass") {
		t.Fatal("expected VerifyPassword to fail for wrong password")
	}
	if VerifyPassword("", "secret123") {
		t.Fatal("expected empty hash to fail")
	}
}

func TestJWTGenerateAndParse(t *testing.T) {
	mgr := NewJWTManager("super-secret-key-for-tests", 30*time.Minute, 7*24*time.Hour)
	uid := uuid.New()
	pid := uuid.New()

	pair, err := mgr.GeneratePair(uid, pid, "admin@example.com", true)
	if err != nil {
		t.Fatalf("GeneratePair error: %v", err)
	}
	if pair.AccessToken == "" || pair.RefreshToken == "" {
		t.Fatal("expected non-empty access and refresh tokens")
	}
	if pair.ExpiresIn != 1800 {
		t.Fatalf("expected expires_in=1800, got %d", pair.ExpiresIn)
	}

	claims, err := mgr.Parse(pair.AccessToken, TokenTypeAccess)
	if err != nil {
		t.Fatalf("Parse access token error: %v", err)
	}
	if claims.UserID != uid || claims.ProfileID != pid || !claims.IsAdmin || claims.Email != "admin@example.com" {
		t.Fatalf("unexpected claims: %+v", claims)
	}

	if _, err := mgr.Parse(pair.AccessToken, TokenTypeRefresh); err == nil {
		t.Fatal("expected error when parsing access token as refresh token")
	}

	refClaims, err := mgr.Parse(pair.RefreshToken, TokenTypeRefresh)
	if err != nil {
		t.Fatalf("Parse refresh token error: %v", err)
	}
	if refClaims.UserID != uid {
		t.Fatalf("unexpected refresh user id: %v", refClaims.UserID)
	}

	otherMgr := NewJWTManager("different-secret", time.Minute, time.Hour)
	if _, err := otherMgr.Parse(pair.AccessToken, TokenTypeAccess); err == nil {
		t.Fatal("expected token signed with different secret to fail")
	}
}

func TestAdminEmailCheck(t *testing.T) {
	cfg := &config.Config{
		AdminEmails: map[string]struct{}{
			"admin@example.com": {},
		},
	}
	if !cfg.IsAdminEmail("ADMIN@example.com ") {
		t.Fatal("expected case-insensitive admin match")
	}
	if cfg.IsAdminEmail("user@example.com") {
		t.Fatal("expected non-admin email to return false")
	}
}
