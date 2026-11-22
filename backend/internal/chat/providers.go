package chat

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
)

type Message struct {
	Role    string `json:"role"` // "user" | "assistant"
	Content string `json:"content"`
}

type AIOutput struct {
	Reply            string   `json:"reply"`
	RecommendedSlugs []string `json:"recommended_slugs"`
}

type Provider interface {
	Name() string
	Model() string
	Complete(ctx context.Context, systemPrompt string, history []Message) (AIOutput, error)
}

// GeminiProvider calls the Google Gemini Generative Language REST API.
type GeminiProvider struct {
	baseURL string
	apiKey  string
	model   string
	client  *http.Client
}

func NewGeminiProvider(apiKey, model string) *GeminiProvider {
	if model == "" {
		model = "gemini-2.5-flash"
	}
	return &GeminiProvider{
		baseURL: "https://generativelanguage.googleapis.com/v1beta",
		apiKey:  strings.TrimSpace(apiKey),
		model:   model,
		client:  &http.Client{},
	}
}

func (g *GeminiProvider) Name() string  { return "gemini" }
func (g *GeminiProvider) Model() string { return g.model }

func (g *GeminiProvider) Complete(ctx context.Context, systemPrompt string, history []Message) (AIOutput, error) {
	type part struct {
		Text string `json:"text"`
	}
	type content struct {
		Role  string `json:"role,omitempty"`
		Parts []part `json:"parts"`
	}

	contents := make([]content, 0, len(history))
	for _, m := range history {
		role := "user"
		if m.Role == "assistant" {
			role = "model"
		}
		contents = append(contents, content{
			Role:  role,
			Parts: []part{{Text: m.Content}},
		})
	}

	reqBody := map[string]any{
		"systemInstruction": map[string]any{
			"parts": []part{{Text: systemPrompt}},
		},
		"contents": contents,
		"generationConfig": map[string]any{
			"temperature":      0.4,
			"maxOutputTokens":  600,
			"thinkingConfig":   map[string]any{"thinkingBudget": 0},
			"responseMimeType": "application/json",
			"responseSchema": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"reply": map[string]any{"type": "STRING"},
					"recommended_slugs": map[string]any{
						"type":  "ARRAY",
						"items": map[string]any{"type": "STRING"},
					},
				},
				"required": []string{"reply", "recommended_slugs"},
			},
		},
	}

	payload, err := json.Marshal(reqBody)
	if err != nil {
		return AIOutput{}, err
	}

	endpoint := fmt.Sprintf("%s/models/%s:generateContent", strings.TrimRight(g.baseURL, "/"), g.model)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return AIOutput{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-goog-api-key", g.apiKey)

	resp, err := g.client.Do(req)
	if err != nil {
		return AIOutput{}, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return AIOutput{}, err
	}
	if resp.StatusCode != http.StatusOK {
		return AIOutput{}, fmt.Errorf("gemini HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var raw struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		return AIOutput{}, fmt.Errorf("decode gemini response: %w", err)
	}
	if len(raw.Candidates) == 0 || len(raw.Candidates[0].Content.Parts) == 0 {
		return AIOutput{}, errors.New("gemini returned no candidate text")
	}

	return parseAIJSON(raw.Candidates[0].Content.Parts[0].Text)
}

// OpenAICompatProvider works with OpenAI, Groq, OpenRouter, or any /chat/completions API.
type OpenAICompatProvider struct {
	baseURL string
	apiKey  string
	model   string
	client  *http.Client
}

func NewOpenAICompatProvider(baseURL, apiKey, model string) *OpenAICompatProvider {
	return &OpenAICompatProvider{
		baseURL: strings.TrimRight(baseURL, "/"),
		apiKey:  apiKey,
		model:   model,
		client:  &http.Client{},
	}
}

func (o *OpenAICompatProvider) Name() string  { return "openai-compat" }
func (o *OpenAICompatProvider) Model() string { return o.model }

func (o *OpenAICompatProvider) Complete(ctx context.Context, systemPrompt string, history []Message) (AIOutput, error) {
	msgs := make([]Message, 0, len(history)+1)
	msgs = append(msgs, Message{Role: "system", Content: systemPrompt})
	for _, m := range history {
		role := "user"
		if m.Role == "assistant" {
			role = "assistant"
		}
		msgs = append(msgs, Message{Role: role, Content: m.Content})
	}

	reqBody := map[string]any{
		"model":           o.model,
		"messages":        msgs,
		"temperature":     0.4,
		"max_tokens":      450,
		"response_format": map[string]string{"type": "json_object"},
	}

	payload, err := json.Marshal(reqBody)
	if err != nil {
		return AIOutput{}, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, o.baseURL+"/chat/completions", bytes.NewReader(payload))
	if err != nil {
		return AIOutput{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+o.apiKey)

	resp, err := o.client.Do(req)
	if err != nil {
		return AIOutput{}, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return AIOutput{}, err
	}
	if resp.StatusCode != http.StatusOK {
		return AIOutput{}, fmt.Errorf("ai HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var raw struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		return AIOutput{}, fmt.Errorf("decode ai response: %w", err)
	}
	if len(raw.Choices) == 0 {
		return AIOutput{}, errors.New("ai returned no choices")
	}

	return parseAIJSON(raw.Choices[0].Message.Content)
}

func parseAIJSON(rawText string) (AIOutput, error) {
	trimmed := strings.TrimSpace(rawText)
	trimmed = strings.TrimPrefix(trimmed, "```json")
	trimmed = strings.TrimPrefix(trimmed, "```")
	trimmed = strings.TrimSuffix(trimmed, "```")
	trimmed = strings.TrimSpace(trimmed)

	var out AIOutput
	if err := json.Unmarshal([]byte(trimmed), &out); err == nil && strings.TrimSpace(out.Reply) != "" {
		out.Reply = strings.TrimSpace(out.Reply)
		return out, nil
	}

	if trimmed == "" {
		return AIOutput{}, errors.New("empty AI reply")
	}
	return AIOutput{Reply: trimmed}, nil
}
