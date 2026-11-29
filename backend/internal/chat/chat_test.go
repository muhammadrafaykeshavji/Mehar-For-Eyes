package chat

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"mehar/backend/internal/settings"
)

func int32Ptr(v int32) *int32 { return &v }

func TestBuildSystemPromptIncludesLiveData(t *testing.T) {
	shop := shopContext{
		ShopName:         "Mehar Opticals",
		Tagline:          "Fine Eyewear",
		WhatsappNumber:   "923210000000",
		Address:          "MM Alam Road, Lahore",
		OpeningHours:     "Mon-Sat 11am-9pm",
		AiBusinessNotes:  "Free cash on delivery in Lahore.",
		ShowVirtualTryOn: false,
		LensOptions: []settings.LensOption{
			{Title: "Blue-Cut", Badge: "Popular", Description: "Screen glare filter", PriceHint: "PKR 2,800"},
		},
		Catalog: []catalogItem{
			{
				Slug:       "real-aviator",
				Name:       "Real Aviator Gold",
				Brand:      "Mehar",
				Category:   "sunglasses",
				Gender:     "unisex",
				FrameShape: "aviator",
				Material:   "Titanium",
				Color:      "Gold",
				Price:      int32Ptr(6800),
			},
		},
	}

	prompt := buildSystemPrompt(shop)
	for _, want := range []string{
		"Mehar Opticals",
		"Free cash on delivery in Lahore.",
		"PKR 2,800",
		"slug=real-aviator",
		"PKR 6800",
		"Virtual face try-on is currently turned OFF",
		"walk-in / first-come, first-served basis",
	} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("expected prompt to contain %q, got:\n%s", want, prompt)
		}
	}
}

func TestFilterRecommendationsDropsHallucinationsAndCapsAtTwo(t *testing.T) {
	catalog := []catalogItem{
		{Slug: "frame-1", Name: "One", FrameShape: "round", Price: int32Ptr(4000)},
		{Slug: "frame-2", Name: "Two", FrameShape: "aviator", Price: int32Ptr(6000)},
		{Slug: "frame-3", Name: "Three", FrameShape: "rectangle", Price: int32Ptr(5000)},
	}
	cards := filterRecommendations(
		[]string{"hallucinated-slug", "frame-2", "frame-2", "frame-1", "frame-3"},
		catalog,
	)
	if len(cards) != 2 {
		t.Fatalf("expected 2 cards, got %d", len(cards))
	}
	if cards[0].Slug != "frame-2" || cards[1].Slug != "frame-1" {
		t.Fatalf("unexpected cards order/content: %+v", cards)
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (fn roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) {
	return fn(r)
}

func TestGeminiProviderParsesJSONResponse(t *testing.T) {
	g := NewGeminiProvider("test-key", "gemini-2.5-flash")
	g.baseURL = "https://mock.gemini.local/v1beta"
	g.client = &http.Client{
		Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
			if r.Header.Get("x-goog-api-key") != "test-key" {
				t.Fatalf("missing x-goog-api-key header")
			}
			if !strings.HasSuffix(r.URL.Path, "/models/gemini-2.5-flash:generateContent") {
				t.Fatalf("unexpected path: %s", r.URL.Path)
			}
			rec := httptest.NewRecorder()
			rec.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(rec).Encode(map[string]any{
				"candidates": []map[string]any{
					{
						"content": map[string]any{
							"parts": []map[string]string{
								{"text": `{"reply":"Check out this aviator.","recommended_slugs":["real-aviator"]}`},
							},
						},
					},
				},
			})
			return rec.Result(), nil
		}),
	}

	out, err := g.Complete(context.Background(), "system", []Message{{Role: "user", Content: "aviators?"}})
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if out.Reply != "Check out this aviator." || len(out.RecommendedSlugs) != 1 || out.RecommendedSlugs[0] != "real-aviator" {
		t.Fatalf("unexpected parsed output: %+v", out)
	}
}

func TestSanitizeHistoryValidation(t *testing.T) {
	if _, err := sanitizeHistory([]Message{{Role: "assistant", Content: "hi"}}); err == nil {
		t.Fatal("expected error when last message is not from user")
	}
	if _, err := sanitizeHistory([]Message{{Role: "system", Content: "hack"}}); err == nil {
		t.Fatal("expected error for invalid role")
	}
	longText := strings.Repeat("a", maxMessageRunes+50)
	msgs, err := sanitizeHistory([]Message{{Role: "user", Content: longText}})
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if len([]rune(msgs[0].Content)) != maxMessageRunes {
		t.Fatalf("expected truncated message of %d runes, got %d", maxMessageRunes, len([]rune(msgs[0].Content)))
	}
}

func TestNewGeminiProviderNormalizesKeyAndDefaults(t *testing.T) {
	g := NewGeminiProvider(" AQ.fake-key ", "")
	if g.baseURL != "https://generativelanguage.googleapis.com/v1beta" {
		t.Fatalf("expected AI Studio baseURL, got %q", g.baseURL)
	}
	if g.apiKey != "AQ.fake-key" {
		t.Fatalf("expected trimmed apiKey, got %q", g.apiKey)
	}
	if g.Model() != "gemini-2.5-flash" {
		t.Fatalf("expected default model gemini-2.5-flash, got %q", g.Model())
	}
}
