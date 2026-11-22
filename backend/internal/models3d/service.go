// Package models3d generates and serves AI-made 3D frame models for the virtual try-on.
package models3d

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const jobTimeout = 12 * time.Minute

type Service struct {
	pool      *pgxpool.Pool
	uploadDir string
	publicDir string
	provider  Provider // nil => feature disabled
	sem       chan struct{}
	log       *slog.Logger
}

func NewService(pool *pgxpool.Pool, uploadDir, publicDir string, provider Provider, log *slog.Logger) *Service {
	return &Service{
		pool:      pool,
		uploadDir: filepath.Clean(uploadDir),
		publicDir: filepath.Clean(publicDir),
		provider:  provider,
		sem:       make(chan struct{}, 1), // free GPU quotas: one job at a time
		log:       log,
	}
}

// RecoverStale marks jobs left "pending" by a previous process as failed.
func (s *Service) RecoverStale(ctx context.Context) {
	_, _ = s.pool.Exec(ctx,
		`UPDATE product_models SET status='failed', error='Interrupted by a server restart. Please generate again.', updated_at=now() WHERE status='pending'`)
}

type statusDTO struct {
	Enabled        bool   `json:"enabled"`
	FeatureEnabled bool   `json:"featureEnabled"`
	Status         string `json:"status"` // none | pending | ready | failed
	URL            string `json:"url,omitempty"`
	Yaw            int16  `json:"yaw"`
	Error          string `json:"error,omitempty"`
	UpdatedAt      string `json:"updatedAt,omitempty"`
}

func (s *Service) isFeatureEnabled(ctx context.Context) bool {
	var enabled bool
	if err := s.pool.QueryRow(ctx, `SELECT show_virtual_try_on FROM site_settings WHERE id = 1`).Scan(&enabled); err != nil {
		return false
	}
	return enabled
}

func (s *Service) status(ctx context.Context, productID uuid.UUID) (statusDTO, error) {
	dto := statusDTO{
		Enabled:        s.provider != nil,
		FeatureEnabled: s.isFeatureEnabled(ctx),
		Status:         "none",
	}
	var path, errMsg, status string
	var yaw int16
	var updated time.Time
	err := s.pool.QueryRow(ctx,
		`SELECT status, path, error, yaw, updated_at FROM product_models WHERE product_id=$1`, productID).
		Scan(&status, &path, &errMsg, &yaw, &updated)
	if errors.Is(err, pgx.ErrNoRows) {
		return dto, nil
	}
	if err != nil {
		return dto, err
	}
	dto.Status = status
	dto.Error = errMsg
	dto.Yaw = yaw
	dto.UpdatedAt = updated.UTC().Format(time.RFC3339)
	if status == "ready" {
		dto.URL = path
	}
	return dto, nil
}

// SetYaw handles PATCH /api/admin/products/{id}/model with {"yaw": 0..3}.
func (s *Service) SetYaw(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid product id")
		return
	}
	var body struct {
		Yaw int `json:"yaw"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<10)).Decode(&body); err != nil || body.Yaw < 0 || body.Yaw > 3 {
		writeError(w, http.StatusBadRequest, "yaw must be 0, 1, 2 or 3")
		return
	}
	tag, err := s.pool.Exec(r.Context(),
		`UPDATE product_models SET yaw=$2, updated_at=now() WHERE product_id=$1`, id, body.Yaw)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "no model for this product")
		return
	}
	dto, _ := s.status(r.Context(), id)
	writeJSON(w, http.StatusOK, dto)
}

// GetAdmin handles GET /api/admin/products/{id}/model.
func (s *Service) GetAdmin(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid product id")
		return
	}
	dto, err := s.status(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	writeJSON(w, http.StatusOK, dto)
}

// GetPublic handles GET /api/products/{slug}/model.
func (s *Service) GetPublic(w http.ResponseWriter, r *http.Request) {
	var id uuid.UUID
	err := s.pool.QueryRow(r.Context(), `SELECT id FROM products WHERE slug=$1`, chi.URLParam(r, "slug")).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "product not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	dto, err := s.status(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	// Public callers only need to know whether the feature and a model are ready.
	pub := statusDTO{Status: "none"}
	if dto.FeatureEnabled && dto.Status == "ready" {
		pub.Status, pub.URL, pub.Yaw = "ready", dto.URL, dto.Yaw
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, pub)
}

// Generate handles POST /api/admin/products/{id}/model: starts a background job.
func (s *Service) Generate(w http.ResponseWriter, r *http.Request) {
	if !s.isFeatureEnabled(r.Context()) {
		writeError(w, http.StatusForbidden, "Virtual Try-On is currently turned off in Admin Settings")
		return
	}
	if s.provider == nil {
		writeError(w, http.StatusServiceUnavailable, "3D generation is disabled on this server (MODEL_PROVIDER=off)")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid product id")
		return
	}

	var imgURL string
	err = s.pool.QueryRow(r.Context(),
		`SELECT path FROM product_images WHERE product_id=$1 ORDER BY position LIMIT 1`, id).Scan(&imgURL)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "upload a product photo first; the 3D model is generated from it")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	var diskPath string
	if strings.HasPrefix(imgURL, "/uploads/") {
		diskPath = filepath.Join(s.uploadDir, filepath.FromSlash(strings.TrimPrefix(imgURL, "/uploads/")))
	} else {
		diskPath = filepath.Join(s.publicDir, filepath.FromSlash(strings.TrimPrefix(imgURL, "/")))
	}

	// Claim the slot; refuse if a job for this product is already running.
	tag, err := s.pool.Exec(r.Context(), `
		INSERT INTO product_models (product_id, status, provider)
		VALUES ($1, 'pending', $2)
		ON CONFLICT (product_id) DO UPDATE
		   SET status='pending', error='', provider=$2, updated_at=now()
		 WHERE product_models.status <> 'pending'`, id, s.provider.Name())
	if err != nil {
		var pgErr interface{ SQLState() string }
		if errors.As(err, &pgErr) && pgErr.SQLState() == "23503" {
			writeError(w, http.StatusNotFound, "product not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusConflict, "a model is already being generated for this product")
		return
	}

	go s.runJob(id, diskPath)

	dto, _ := s.status(r.Context(), id)
	writeJSON(w, http.StatusAccepted, dto)
}

func (s *Service) runJob(id uuid.UUID, imagePath string) {
	ctx, cancel := context.WithTimeout(context.Background(), jobTimeout)
	defer cancel()

	s.sem <- struct{}{}
	defer func() { <-s.sem }()

	fail := func(err error) {
		s.log.Warn("3d model generation failed", "product", id, "err", err)
		msg := err.Error()
		if len(msg) > 300 {
			msg = msg[:300]
		}
		_, _ = s.pool.Exec(context.Background(),
			`UPDATE product_models SET status='failed', error=$2, updated_at=now() WHERE product_id=$1`, id, msg)
	}

	img, err := os.ReadFile(imagePath)
	if err != nil {
		fail(fmt.Errorf("could not read product photo: %w", err))
		return
	}
	glb, err := s.provider.Generate(ctx, img, filepath.Base(imagePath))
	if err != nil {
		fail(err)
		return
	}

	// Unique file name per generation: /uploads is served with immutable caching.
	dir := filepath.Join(s.uploadDir, "products", id.String())
	if err := os.MkdirAll(dir, 0o755); err != nil {
		fail(err)
		return
	}
	name := fmt.Sprintf("model-%d.glb", time.Now().UnixNano())
	tmp := filepath.Join(dir, name+".tmp")
	if err := os.WriteFile(tmp, glb, 0o644); err != nil {
		fail(err)
		return
	}
	if err := os.Rename(tmp, filepath.Join(dir, name)); err != nil {
		fail(err)
		return
	}

	var old string
	_ = s.pool.QueryRow(ctx, `SELECT path FROM product_models WHERE product_id=$1`, id).Scan(&old)
	_, err = s.pool.Exec(ctx,
		`UPDATE product_models SET status='ready', path=$2, error='', updated_at=now() WHERE product_id=$1`,
		id, "/uploads/products/"+id.String()+"/"+name)
	if err != nil {
		fail(err)
		return
	}
	s.removeFile(old)
	s.log.Info("3d model generated", "product", id, "bytes", len(glb))
}

// Delete handles DELETE /api/admin/products/{id}/model.
func (s *Service) Delete(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid product id")
		return
	}
	var path string
	err = s.pool.QueryRow(r.Context(),
		`DELETE FROM product_models WHERE product_id=$1 AND status <> 'pending' RETURNING path`, id).Scan(&path)
	if errors.Is(err, pgx.ErrNoRows) {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	s.removeFile(path)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Service) removeFile(urlPath string) {
	if !strings.HasPrefix(urlPath, "/uploads/products/") || !strings.HasSuffix(urlPath, ".glb") {
		return
	}
	disk := filepath.Join(s.uploadDir, filepath.FromSlash(strings.TrimPrefix(urlPath, "/uploads/")))
	if strings.HasPrefix(disk, s.uploadDir+string(os.PathSeparator)) {
		_ = os.Remove(disk)
	}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
