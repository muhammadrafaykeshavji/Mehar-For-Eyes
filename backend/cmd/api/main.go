package main

import (
	"context"
	"errors"
	"log/slog"
	nethttp "net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"mehar/backend/internal/auth"
	"mehar/backend/internal/chat"
	"mehar/backend/internal/config"
	"mehar/backend/internal/customer"
	"mehar/backend/internal/db"
	"mehar/backend/internal/db/sqlcgen"
	apihttp "mehar/backend/internal/http"
	"mehar/backend/internal/images"
	"mehar/backend/internal/models3d"
	"mehar/backend/internal/products"
	"mehar/backend/internal/settings"
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(log); err != nil {
		log.Error("fatal", "err", err)
		os.Exit(1)
	}
}

// purgeSessions deletes expired admin and customer sessions hourly until ctx is done.
func purgeSessions(ctx context.Context, q *sqlcgen.Queries, custSvc *customer.Service) {
	t := time.NewTicker(time.Hour)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			_ = q.DeleteExpiredSessions(ctx)
			_ = custSvc.PurgeExpiredSessions(ctx)
		}
	}
}

func run(log *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if err := db.Migrate(cfg.DatabaseURL); err != nil {
		return err
	}
	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	queries := sqlcgen.New(pool)
	custSvc := customer.NewService(pool, customer.Config{
		CookieSecure: cfg.CookieSecure,
		TrustProxy:   cfg.TrustProxy,
		UploadDir:    cfg.UploadDir,
	})
	go purgeSessions(ctx, queries, custSvc)

	authSvc := auth.NewService(auth.Config{
		AdminEmail:        cfg.AdminEmail,
		AdminPasswordHash: cfg.AdminPasswordHash,
		AllowOrigin:       cfg.AllowOrigin,
		CookieSecure:      cfg.CookieSecure,
		TrustProxy:        cfg.TrustProxy,
	}, queries)

	imgSvc := images.NewService(queries, cfg.UploadDir)
	prodSvc := products.NewService(queries, imgSvc.RemoveProductDir)
	settingsSvc := settings.NewService(queries)

	var modelProvider models3d.Provider
	if cfg.ModelProvider == "huggingface" {
		modelProvider = models3d.NewHuggingFace(cfg.HFSpaceURL, cfg.HFToken)
	}
	modelsSvc := models3d.NewService(pool, cfg.UploadDir, cfg.PublicDir, modelProvider, log)
	modelsSvc.RecoverStale(ctx)

	var chatProvider chat.Provider
	if cfg.GeminiAPIKey != "" {
		chatProvider = chat.NewGeminiProvider(cfg.GeminiAPIKey, cfg.GeminiModel)
	} else if cfg.AIAPIKey != "" && cfg.AIBaseURL != "" && cfg.AIModel != "" {
		chatProvider = chat.NewOpenAICompatProvider(cfg.AIBaseURL, cfg.AIAPIKey, cfg.AIModel)
	}
	chatSvc := chat.NewService(pool, chatProvider, cfg.TrustProxy, log)

	srv := &nethttp.Server{
		Addr:         cfg.Addr,
		Handler:      apihttp.NewRouter(pool, authSvc, prodSvc, imgSvc, settingsSvc, modelsSvc, chatSvc, custSvc, cfg.UploadDir),
		ReadTimeout:  cfg.ReadTimeout,
		WriteTimeout: cfg.WriteTimeout,
	}

	errCh := make(chan error, 1)
	go func() {
		log.Info("listening", "addr", cfg.Addr)
		errCh <- srv.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if !errors.Is(err, nethttp.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(shutdownCtx)
	}
	return nil
}
