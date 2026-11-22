// Package config loads service configuration from environment variables.
package config

import (
	"errors"
	"os"
	"strings"
	"time"
)

type Config struct {
	Addr              string
	DatabaseURL       string
	UploadDir         string
	AllowOrigin       string
	AdminEmail        string
	AdminPasswordHash string
	CookieSecure      bool
	TrustProxy        bool
	ReadTimeout       time.Duration
	WriteTimeout      time.Duration

	// 3D model generation (virtual try-on). ModelProvider: "huggingface" (default) or "off".
	ModelProvider string
	HFSpaceURL    string
	HFToken       string
	PublicDir     string

	// AI Optical Stylist chat endpoint.
	GeminiAPIKey string
	GeminiModel  string
	AIBaseURL    string
	AIAPIKey     string
	AIModel      string
}

func Load() (Config, error) {
	addr := os.Getenv("API_ADDR")
	if addr == "" {
		if port := strings.TrimSpace(os.Getenv("PORT")); port != "" {
			addr = ":" + strings.TrimPrefix(port, ":")
		} else {
			addr = ":8080"
		}
	}
	c := Config{
		Addr:              addr,
		DatabaseURL:       os.Getenv("DATABASE_URL"),
		UploadDir:         getenv("UPLOAD_DIR", "/data/uploads"),
		AllowOrigin:       strings.TrimRight(getenv("ALLOW_ORIGIN", "http://localhost:3000"), "/"),
		AdminEmail:        os.Getenv("ADMIN_EMAIL"),
		AdminPasswordHash: os.Getenv("ADMIN_PASSWORD_HASH"),
		CookieSecure:      getenv("COOKIE_SECURE", "true") != "false",
		TrustProxy:        getenv("TRUST_PROXY", "false") == "true",
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		ModelProvider:     getenv("MODEL_PROVIDER", "huggingface"),
		HFSpaceURL:        getenv("HF_SPACE_URL", "https://trellis-community-trellis.hf.space"),
		HFToken:           os.Getenv("HF_TOKEN"),
		PublicDir:         getenv("PUBLIC_DIR", "../public"),
		GeminiAPIKey:      os.Getenv("GEMINI_API_KEY"),
		GeminiModel:       getenv("GEMINI_MODEL", "gemini-2.5-flash"),
		AIBaseURL:         os.Getenv("AI_BASE_URL"),
		AIAPIKey:          os.Getenv("AI_API_KEY"),
		AIModel:           os.Getenv("AI_MODEL"),
	}
	switch {
	case c.DatabaseURL == "":
		return Config{}, errors.New("config: DATABASE_URL is required")
	case c.AdminEmail == "":
		return Config{}, errors.New("config: ADMIN_EMAIL is required")
	case !strings.HasPrefix(c.AdminPasswordHash, "$argon2id$"):
		return Config{}, errors.New("config: ADMIN_PASSWORD_HASH must be an argon2id hash (run: go run ./cmd/hashpw)")
	}
	return c, nil
}

func getenv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
