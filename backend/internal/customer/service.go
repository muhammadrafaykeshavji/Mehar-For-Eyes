// Package customer implements customer authentication, session middleware,
// and customer portal / admin order & appointment endpoints.
package customer

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"mehar/backend/internal/auth"
)

const (
	CookieName      = "customer_session"
	SessionDuration = 30 * 24 * time.Hour

	// Used when login email is unknown so password verification timing stays uniform.
	dummyArgon2Hash = "$argon2id$v=19$m=65536,t=3,p=2$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
)

type Config struct {
	CookieSecure bool
	TrustProxy   bool
	UploadDir    string
}

type Service struct {
	pool         *pgxpool.Pool
	cfg          Config
	limiter      *auth.RateLimiter
	orderLimiter *auth.RateLimiter
	trackLimiter *auth.RateLimiter
}

func NewService(pool *pgxpool.Pool, cfg Config) *Service {
	return &Service{
		pool:         pool,
		cfg:          cfg,
		limiter:      auth.NewRateLimiter(10, 15*time.Minute),
		orderLimiter: auth.NewRateLimiter(15, 15*time.Minute),
		trackLimiter: auth.NewRateLimiter(20, 15*time.Minute),
	}
}

type CustomerDTO struct {
	ID          uuid.UUID `json:"id"`
	Email       string    `json:"email"`
	FullName    string    `json:"fullName"`
	Phone       string    `json:"phone"`
	AddressLine string    `json:"addressLine"`
	City        string    `json:"city"`
	Notes       string    `json:"notes"`
	CreatedAt   time.Time `json:"createdAt"`
}

type CountsDTO struct {
	Wishlist      int `json:"wishlist"`
	Prescriptions int `json:"prescriptions"`
	Orders        int `json:"orders"`
	Appointments  int `json:"appointments"`
}

type contextKey string

const customerCtxKey contextKey = "authenticated_customer"

func customerFromContext(ctx context.Context) (CustomerDTO, bool) {
	c, ok := ctx.Value(customerCtxKey).(CustomerDTO)
	return c, ok
}

func (s *Service) featureFlags(ctx context.Context) (portal, ordering, appointments bool) {
	portal, ordering, appointments = true, true, false
	if s.pool == nil {
		return portal, ordering, appointments
	}
	_ = s.pool.QueryRow(ctx, `
		SELECT show_customer_portal, show_online_ordering, show_appointments
		FROM site_settings WHERE id = 1 LIMIT 1
	`).Scan(&portal, &ordering, &appointments)
	return portal, ordering, appointments
}

// PurgeExpiredSessions deletes expired customer sessions.
func (s *Service) PurgeExpiredSessions(ctx context.Context) error {
	if s.pool == nil {
		return nil
	}
	_, err := s.pool.Exec(ctx, `DELETE FROM customer_sessions WHERE expires_at <= now()`)
	return err
}

func normalizeEmail(raw string) (string, bool) {
	trimmed := strings.ToLower(strings.TrimSpace(raw))
	if trimmed == "" || len(trimmed) > 254 {
		return "", false
	}
	addr, err := mail.ParseAddress(trimmed)
	if err != nil || strings.ToLower(addr.Address) != trimmed || !strings.Contains(trimmed, ".") {
		return "", false
	}
	return trimmed, true
}

func validatePassword(pw string) error {
	if len(pw) < 8 {
		return errors.New("password must be at least 8 characters")
	}
	if len(pw) > 128 {
		return errors.New("password must be 128 characters or fewer")
	}
	return nil
}

// Signup handles POST /api/customer/signup.
func (s *Service) Signup(w http.ResponseWriter, r *http.Request) {
	portal, _, _ := s.featureFlags(r.Context())
	if !portal {
		writeError(w, http.StatusForbidden, "customer portal is currently disabled")
		return
	}
	if !s.limiter.Allow(s.clientIP(r)) {
		w.Header().Set("Retry-After", "900")
		writeError(w, http.StatusTooManyRequests, "too many attempts, please try again later")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 8192)
	var req struct {
		Email    string `json:"email"`
		Password string `json:"password"`
		FullName string `json:"fullName"`
		Phone    string `json:"phone"`
		City     string `json:"city"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	email, ok := normalizeEmail(req.Email)
	if !ok {
		writeError(w, http.StatusBadRequest, "please enter a valid email address")
		return
	}
	if err := validatePassword(req.Password); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	fullName := strings.TrimSpace(req.FullName)
	if len(fullName) < 1 || len(fullName) > 120 {
		writeError(w, http.StatusBadRequest, "full name is required (max 120 characters)")
		return
	}
	phone := strings.TrimSpace(req.Phone)
	if len(phone) > 40 {
		writeError(w, http.StatusBadRequest, "phone number is too long")
		return
	}
	city := strings.TrimSpace(req.City)
	if city == "" {
		city = "Karachi"
	} else if len(city) > 80 {
		writeError(w, http.StatusBadRequest, "city is too long")
		return
	}

	pwHash, err := auth.HashPassword(req.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create account")
		return
	}

	var cust CustomerDTO
	err = s.pool.QueryRow(r.Context(), `
		INSERT INTO customers (email, password_hash, full_name, phone, city)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id, email, full_name, phone, address_line, city, notes, created_at
	`, email, pwHash, fullName, phone, city).Scan(
		&cust.ID, &cust.Email, &cust.FullName, &cust.Phone,
		&cust.AddressLine, &cust.City, &cust.Notes, &cust.CreatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			writeError(w, http.StatusConflict, "an account with this email already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not create account")
		return
	}

	if err := s.issueSessionCookie(r.Context(), w, cust.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not start session")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{"customer": cust})
}

// Login handles POST /api/customer/login.
func (s *Service) Login(w http.ResponseWriter, r *http.Request) {
	portal, _, _ := s.featureFlags(r.Context())
	if !portal {
		writeError(w, http.StatusForbidden, "customer portal is currently disabled")
		return
	}
	ip := s.clientIP(r)
	// Only failed attempts consume the budget so successful logins are not locked out.
	if s.limiter.Blocked(ip) {
		w.Header().Set("Retry-After", "900")
		writeError(w, http.StatusTooManyRequests, "too many login attempts, try again later")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var req struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" || req.Password == "" {
		writeError(w, http.StatusBadRequest, "email and password are required")
		return
	}

	var cust CustomerDTO
	var storedHash string
	err := s.pool.QueryRow(r.Context(), `
		SELECT id, email, password_hash, full_name, phone, address_line, city, notes, created_at
		FROM customers
		WHERE email = $1
	`, email).Scan(
		&cust.ID, &cust.Email, &storedHash, &cust.FullName, &cust.Phone,
		&cust.AddressLine, &cust.City, &cust.Notes, &cust.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			_, _ = auth.VerifyPassword(req.Password, dummyArgon2Hash)
			_ = s.limiter.RecordFailure(ip)
			writeError(w, http.StatusUnauthorized, "invalid email or password")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}

	ok, err := auth.VerifyPassword(req.Password, storedHash)
	if err != nil || !ok {
		_ = s.limiter.RecordFailure(ip)
		writeError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}

	if err := s.issueSessionCookie(r.Context(), w, cust.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not start session")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"customer": cust})
}

// Logout handles POST /api/customer/logout.
func (s *Service) Logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(CookieName); err == nil && c.Value != "" {
		_, _ = s.pool.Exec(r.Context(), `DELETE FROM customer_sessions WHERE token_hash = $1`, hashToken(c.Value))
	}
	http.SetCookie(w, s.cookie("", time.Unix(0, 0)))
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// RequireCustomer rejects requests without a valid, unexpired customer_session cookie.
func (s *Service) RequireCustomer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(CookieName)
		if err != nil || c.Value == "" {
			writeError(w, http.StatusUnauthorized, "unauthorized")
			return
		}
		if s.pool == nil {
			writeError(w, http.StatusUnauthorized, "unauthorized")
			return
		}

		var cust CustomerDTO
		err = s.pool.QueryRow(r.Context(), `
			SELECT c.id, c.email, c.full_name, c.phone, c.address_line, c.city, c.notes, c.created_at
			FROM customer_sessions cs
			JOIN customers c ON c.id = cs.customer_id
			WHERE cs.token_hash = $1 AND cs.expires_at > now()
		`, hashToken(c.Value)).Scan(
			&cust.ID, &cust.Email, &cust.FullName, &cust.Phone,
			&cust.AddressLine, &cust.City, &cust.Notes, &cust.CreatedAt,
		)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				writeError(w, http.StatusUnauthorized, "unauthorized")
				return
			}
			writeError(w, http.StatusInternalServerError, "internal error")
			return
		}

		ctx := context.WithValue(r.Context(), customerCtxKey, cust)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// OptionalCustomer attaches CustomerDTO to context if a valid customer_session cookie
// is present, otherwise proceeds cleanly as a guest request.
func (s *Service) OptionalCustomer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.pool != nil {
			if c, err := r.Cookie(CookieName); err == nil && c.Value != "" {
				var cust CustomerDTO
				err = s.pool.QueryRow(r.Context(), `
					SELECT c.id, c.email, c.full_name, c.phone, c.address_line, c.city, c.notes, c.created_at
					FROM customer_sessions cs
					JOIN customers c ON c.id = cs.customer_id
					WHERE cs.token_hash = $1 AND cs.expires_at > now()
				`, hashToken(c.Value)).Scan(
					&cust.ID, &cust.Email, &cust.FullName, &cust.Phone,
					&cust.AddressLine, &cust.City, &cust.Notes, &cust.CreatedAt,
				)
				if err == nil {
					ctx := context.WithValue(r.Context(), customerCtxKey, cust)
					next.ServeHTTP(w, r.WithContext(ctx))
					return
				}
			}
		}
		next.ServeHTTP(w, r)
	})
}

// Me handles GET /api/customer/me.
func (s *Service) Me(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var counts CountsDTO
	err := s.pool.QueryRow(r.Context(), `
		SELECT
			(SELECT COUNT(*)::int FROM customer_wishlist WHERE customer_id = $1),
			(SELECT COUNT(*)::int FROM customer_prescriptions WHERE customer_id = $1),
			(SELECT COUNT(*)::int FROM orders WHERE customer_id = $1),
			(SELECT COUNT(*)::int FROM appointments WHERE customer_id = $1)
	`, cust.ID).Scan(&counts.Wishlist, &counts.Prescriptions, &counts.Orders, &counts.Appointments)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load profile counts")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"customer": cust,
		"counts":   counts,
	})
}

// UpdateProfile handles PUT /api/customer/profile.
func (s *Service) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 8192)
	var req struct {
		FullName    string `json:"fullName"`
		Phone       string `json:"phone"`
		AddressLine string `json:"addressLine"`
		City        string `json:"city"`
		Notes       string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	fullName := strings.TrimSpace(req.FullName)
	if len(fullName) < 1 || len(fullName) > 120 {
		writeError(w, http.StatusBadRequest, "full name is required (max 120 characters)")
		return
	}
	phone := strings.TrimSpace(req.Phone)
	addressLine := strings.TrimSpace(req.AddressLine)
	city := strings.TrimSpace(req.City)
	if city == "" {
		city = "Karachi"
	}
	notes := strings.TrimSpace(req.Notes)

	if len(phone) > 40 || len(addressLine) > 400 || len(city) > 80 || len(notes) > 1000 {
		writeError(w, http.StatusBadRequest, "one or more profile fields exceed maximum length")
		return
	}

	var updated CustomerDTO
	err := s.pool.QueryRow(r.Context(), `
		UPDATE customers
		SET full_name = $2, phone = $3, address_line = $4, city = $5, notes = $6, updated_at = now()
		WHERE id = $1
		RETURNING id, email, full_name, phone, address_line, city, notes, created_at
	`, cust.ID, fullName, phone, addressLine, city, notes).Scan(
		&updated.ID, &updated.Email, &updated.FullName, &updated.Phone,
		&updated.AddressLine, &updated.City, &updated.Notes, &updated.CreatedAt,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not update profile")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"customer": updated})
}

// ChangePassword handles PUT /api/customer/password.
func (s *Service) ChangePassword(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var req struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := validatePassword(req.NewPassword); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var currentHash string
	if err := s.pool.QueryRow(r.Context(), `SELECT password_hash FROM customers WHERE id = $1`, cust.ID).Scan(&currentHash); err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	valid, err := auth.VerifyPassword(req.CurrentPassword, currentHash)
	if err != nil || !valid {
		writeError(w, http.StatusUnauthorized, "current password is incorrect")
		return
	}

	nextHash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not update password")
		return
	}

	if _, err := s.pool.Exec(r.Context(), `
		UPDATE customers SET password_hash = $2, updated_at = now() WHERE id = $1
	`, cust.ID, nextHash); err != nil {
		writeError(w, http.StatusInternalServerError, "could not update password")
		return
	}

	// Revoke all other sessions for this customer while preserving the active cookie.
	if c, err := r.Cookie(CookieName); err == nil && c.Value != "" {
		_, _ = s.pool.Exec(r.Context(), `
			DELETE FROM customer_sessions WHERE customer_id = $1 AND token_hash <> $2
		`, cust.ID, hashToken(c.Value))
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Service) issueSessionCookie(ctx context.Context, w http.ResponseWriter, customerID uuid.UUID) error {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return err
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	expires := time.Now().Add(SessionDuration)

	if _, err := s.pool.Exec(ctx, `
		INSERT INTO customer_sessions (customer_id, token_hash, expires_at)
		VALUES ($1, $2, $3)
	`, customerID, hashToken(token), expires); err != nil {
		return err
	}

	http.SetCookie(w, s.cookie(token, expires))
	return nil
}

func (s *Service) cookie(value string, expires time.Time) *http.Cookie {
	c := &http.Cookie{
		Name:     CookieName,
		Value:    value,
		Path:     "/",
		Expires:  expires,
		HttpOnly: true,
		Secure:   s.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	}
	if value == "" {
		c.MaxAge = -1
	}
	return c
}

func (s *Service) clientIP(r *http.Request) string {
	if s.cfg.TrustProxy {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			parts := strings.Split(xff, ",")
			return strings.TrimSpace(parts[len(parts)-1])
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
