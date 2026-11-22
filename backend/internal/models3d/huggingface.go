package models3d

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"mime/multipart"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// Provider turns a product photo into a binary glTF (GLB) model.
type Provider interface {
	Name() string
	Generate(ctx context.Context, image []byte, filename string) ([]byte, error)
}

// HuggingFace drives a TRELLIS Gradio Space (image -> GLB) over Gradio's HTTP queue API.
// The Space is addressed by URL so it can be swapped for another TRELLIS deployment
// (including a self-hosted one) purely through configuration.
type HuggingFace struct {
	base   string // e.g. https://trellis-community-trellis.hf.space
	token  string // optional; raises the free ZeroGPU quota
	client *http.Client
}

func NewHuggingFace(spaceURL, token string) *HuggingFace {
	return &HuggingFace{
		base:   strings.TrimRight(spaceURL, "/"),
		token:  token,
		client: &http.Client{Timeout: 0}, // per-request limits come from ctx
	}
}

func (h *HuggingFace) Name() string { return "huggingface-trellis" }

type fileData struct {
	Path string         `json:"path"`
	Meta map[string]any `json:"meta"`
}

func gradioFile(path string) fileData {
	return fileData{Path: path, Meta: map[string]any{"_type": "gradio.FileData"}}
}

func (h *HuggingFace) newReq(ctx context.Context, method, u string, body io.Reader) (*http.Request, error) {
	req, err := http.NewRequestWithContext(ctx, method, u, body)
	if err != nil {
		return nil, err
	}
	if h.token != "" {
		req.Header.Set("Authorization", "Bearer "+h.token)
	}
	return req, nil
}

func (h *HuggingFace) Generate(ctx context.Context, image []byte, filename string) ([]byte, error) {
	fns, err := h.functionIndexes(ctx)
	if err != nil {
		return nil, fmt.Errorf("read space config: %w", err)
	}
	for _, n := range []string{"start_session", "preprocess_image", "generate_and_extract_glb"} {
		if _, ok := fns[n]; !ok {
			return nil, fmt.Errorf("space does not expose %q (is it a TRELLIS space?)", n)
		}
	}

	uploaded, err := h.upload(ctx, image, filename)
	if err != nil {
		return nil, fmt.Errorf("upload image: %w", err)
	}

	session := fmt.Sprintf("mehar%x", rand.Uint64())

	if _, err := h.run(ctx, session, fns["start_session"], []any{}); err != nil {
		return nil, fmt.Errorf("start session: %w", err)
	}

	// Removes the studio background so the model only contains the frame.
	pre, err := h.run(ctx, session, fns["preprocess_image"], []any{gradioFile(uploaded)})
	if err != nil {
		return nil, fmt.Errorf("preprocess image: %w", err)
	}
	prePath, err := filePathAt(pre, 0)
	if err != nil {
		return nil, fmt.Errorf("preprocess image: %w", err)
	}

	// Arguments follow the Space's component order; the third slot is hidden gr.State.
	seed := rand.IntN(1_000_000)
	out, err := h.run(ctx, session, fns["generate_and_extract_glb"], []any{
		gradioFile(prePath), []any{}, nil,
		seed, 7.5, 12, 3.0, 12, "stochastic", 0.95, 1024,
	})
	if err != nil {
		return nil, fmt.Errorf("generate model: %w", err)
	}
	glbPath, err := filePathAt(out, 2)
	if err != nil {
		return nil, fmt.Errorf("generate model: %w", err)
	}
	return h.download(ctx, glbPath)
}

func (h *HuggingFace) functionIndexes(ctx context.Context) (map[string]int, error) {
	req, err := h.newReq(ctx, http.MethodGet, h.base+"/config", nil)
	if err != nil {
		return nil, err
	}
	resp, err := h.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("space returned HTTP %d (is it sleeping or broken?)", resp.StatusCode)
	}
	var cfg struct {
		Dependencies []struct {
			ID      int    `json:"id"`
			APIName string `json:"api_name"`
		} `json:"dependencies"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&cfg); err != nil {
		return nil, err
	}
	m := make(map[string]int, len(cfg.Dependencies))
	for _, d := range cfg.Dependencies {
		if d.APIName != "" {
			m[d.APIName] = d.ID
		}
	}
	return m, nil
}

func (h *HuggingFace) upload(ctx context.Context, data []byte, filename string) (string, error) {
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	fw, err := mw.CreateFormFile("files", filename)
	if err != nil {
		return "", err
	}
	if _, err := fw.Write(data); err != nil {
		return "", err
	}
	if err := mw.Close(); err != nil {
		return "", err
	}
	req, err := h.newReq(ctx, http.MethodPost, h.base+"/gradio_api/upload", &buf)
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", mw.FormDataContentType())
	resp, err := h.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	var paths []string
	if err := json.NewDecoder(resp.Body).Decode(&paths); err != nil || len(paths) == 0 {
		return "", errors.New("unexpected upload response")
	}
	return paths[0], nil
}

type queueMsg struct {
	Msg     string `json:"msg"`
	EventID string `json:"event_id"`
	Success bool   `json:"success"`
	Output  struct {
		Data  []json.RawMessage `json:"data"`
		Error string            `json:"error"`
	} `json:"output"`
	Rank int `json:"rank"`
}

// run submits one function call to the Gradio queue and waits for its result.
func (h *HuggingFace) run(ctx context.Context, session string, fnIndex int, data []any) ([]json.RawMessage, error) {
	payload, err := json.Marshal(map[string]any{
		"data": data, "fn_index": fnIndex, "session_hash": session,
	})
	if err != nil {
		return nil, err
	}
	req, err := h.newReq(ctx, http.MethodPost, h.base+"/gradio_api/queue/join", bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := h.client.Do(req)
	if err != nil {
		return nil, err
	}
	var join struct {
		EventID string `json:"event_id"`
		Detail  any    `json:"detail"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&join)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK || join.EventID == "" {
		return nil, fmt.Errorf("queue join failed (HTTP %d) %v", resp.StatusCode, join.Detail)
	}

	sreq, err := h.newReq(ctx, http.MethodGet,
		h.base+"/gradio_api/queue/data?session_hash="+url.QueryEscape(session), nil)
	if err != nil {
		return nil, err
	}
	sresp, err := h.client.Do(sreq)
	if err != nil {
		return nil, err
	}
	defer sresp.Body.Close()
	if sresp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("queue stream HTTP %d", sresp.StatusCode)
	}

	sc := bufio.NewScanner(sresp.Body)
	sc.Buffer(make([]byte, 0, 64*1024), 8*1024*1024)
	for sc.Scan() {
		line := sc.Text()
		if !strings.HasPrefix(line, "data:") {
			continue
		}
		var m queueMsg
		if err := json.Unmarshal([]byte(strings.TrimSpace(line[5:])), &m); err != nil {
			continue
		}
		if m.EventID != "" && m.EventID != join.EventID {
			continue
		}
		switch m.Msg {
		case "process_completed":
			if !m.Success {
				msg := m.Output.Error
				if msg == "" {
					msg = "the AI service reported an error (free GPU quota may be exhausted; try again later)"
				}
				return nil, errors.New(msg)
			}
			return m.Output.Data, nil
		case "queue_full":
			return nil, errors.New("the AI service queue is full; try again later")
		}
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if err := sc.Err(); err != nil {
		return nil, err
	}
	return nil, errors.New("stream ended before the result was ready")
}

// filePathAt extracts a Gradio FileData path from the idx-th output.
func filePathAt(data []json.RawMessage, idx int) (string, error) {
	if idx >= len(data) {
		return "", errors.New("missing output")
	}
	var f struct {
		Path string `json:"path"`
	}
	if err := json.Unmarshal(data[idx], &f); err != nil || f.Path == "" {
		return "", errors.New("no file in output (the model may have failed on this image)")
	}
	return f.Path, nil
}

func (h *HuggingFace) download(ctx context.Context, path string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	req, err := h.newReq(ctx, http.MethodGet, h.base+"/gradio_api/file="+path, nil)
	if err != nil {
		return nil, err
	}
	resp, err := h.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("download HTTP %d", resp.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, 60<<20))
	if err != nil {
		return nil, err
	}
	if len(b) < 12 || string(b[:4]) != "glTF" {
		return nil, errors.New("downloaded file is not a valid GLB")
	}
	return b, nil
}
