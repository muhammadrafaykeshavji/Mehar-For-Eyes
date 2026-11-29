// Package chat serves the public AI Optical Stylist endpoint backed by live shop data.
package chat

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"mehar/backend/internal/auth"
	"mehar/backend/internal/settings"
)

const (
	maxChatBodyBytes = 16 << 10
	maxHistoryTurns  = 8
	maxMessageRunes  = 500
	providerTimeout  = 20 * time.Second
)

type Service struct {
	pool       *pgxpool.Pool
	provider   Provider // nil => fallback to grounded DB search only
	trustProxy bool
	limiter    *auth.RateLimiter
	log        *slog.Logger
}

func NewService(pool *pgxpool.Pool, provider Provider, trustProxy bool, log *slog.Logger) *Service {
	return &Service{
		pool:       pool,
		provider:   provider,
		trustProxy: trustProxy,
		limiter:    auth.NewRateLimiter(15, time.Minute),
		log:        log,
	}
}

type CardDTO struct {
	Slug  string `json:"slug"`
	Name  string `json:"name"`
	Shape string `json:"shape"`
	Price string `json:"price"`
	Image string `json:"image"`
}

type chatResponse struct {
	Reply           string    `json:"reply"`
	Recommendations []CardDTO `json:"recommendations,omitempty"`
	Mode            string    `json:"mode"` // "ai" | "fallback"
}

type catalogItem struct {
	Slug        string
	Name        string
	Brand       string
	Category    string
	Gender      string
	FrameShape  string
	Material    string
	Color       string
	Price       *int32
	Description string
	Image       string
}

type shopContext struct {
	ShopName           string
	Tagline            string
	WhatsappNumber     string
	PhoneNumber        string
	Address            string
	OpeningHours       string
	OfferItems         []string
	LensOptions        []settings.LensOption
	ShowVirtualTryOn   bool
	ShowAiAssistant    bool
	ShowCustomerPortal bool
	ShowOnlineOrdering bool
	ShowAppointments   bool
	AiBusinessNotes    string
	Catalog            []catalogItem
}

// Status handles GET /api/admin/chat/status so Admin Settings can show whether an AI key is configured.
func (s *Service) Status(w http.ResponseWriter, _ *http.Request) {
	if s.provider == nil {
		writeJSON(w, http.StatusOK, map[string]any{
			"configured": false,
			"provider":   "",
			"model":      "",
		})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"configured": true,
		"provider":   s.provider.Name(),
		"model":      s.provider.Model(),
	})
}

// Chat handles POST /api/chat for storefront visitors.
func (s *Service) Chat(w http.ResponseWriter, r *http.Request) {
	ip := s.clientIP(r)
	if !s.limiter.Allow(ip) {
		writeError(w, http.StatusTooManyRequests, "too many messages — please wait a moment and try again")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxChatBodyBytes)
	var body struct {
		Messages []Message `json:"messages"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	history, err := sanitizeHistory(body.Messages)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	shop, err := s.loadShopContext(r.Context())
	if err != nil {
		s.log.Warn("chat: failed to load shop context", "err", err)
		writeError(w, http.StatusInternalServerError, "could not load store catalog")
		return
	}
	if !shop.ShowAiAssistant {
		writeError(w, http.StatusForbidden, "AI assistant is disabled")
		return
	}

	lastQuery := history[len(history)-1].Content
	if s.provider != nil {
		ctx, cancel := context.WithTimeout(r.Context(), providerTimeout)
		defer cancel()

		sysPrompt := buildSystemPrompt(shop)
		out, aiErr := s.provider.Complete(ctx, sysPrompt, history)
		if aiErr == nil && strings.TrimSpace(out.Reply) != "" {
			writeJSON(w, http.StatusOK, chatResponse{
				Reply:           out.Reply,
				Recommendations: filterRecommendations(out.RecommendedSlugs, shop.Catalog),
				Mode:            "ai",
			})
			return
		}
		if aiErr != nil {
			s.log.Warn("chat: AI provider failed, using grounded fallback", "provider", s.provider.Name(), "err", aiErr)
		}
	}

	reply, recs := fallbackReply(lastQuery, shop)
	writeJSON(w, http.StatusOK, chatResponse{
		Reply:           reply,
		Recommendations: recs,
		Mode:            "fallback",
	})
}

func sanitizeHistory(raw []Message) ([]Message, error) {
	cleaned := make([]Message, 0, len(raw))
	for _, m := range raw {
		role := strings.TrimSpace(m.Role)
		if role != "user" && role != "assistant" {
			return nil, errors.New("message role must be user or assistant")
		}
		text := strings.TrimSpace(m.Content)
		if text == "" {
			continue
		}
		if utf8.RuneCountInString(text) > maxMessageRunes {
			runes := []rune(text)
			text = string(runes[:maxMessageRunes])
		}
		cleaned = append(cleaned, Message{Role: role, Content: text})
	}
	if len(cleaned) == 0 || cleaned[len(cleaned)-1].Role != "user" {
		return nil, errors.New("last message must be a non-empty user message")
	}
	if len(cleaned) > maxHistoryTurns {
		cleaned = cleaned[len(cleaned)-maxHistoryTurns:]
	}
	return cleaned, nil
}

func (s *Service) loadShopContext(ctx context.Context) (shopContext, error) {
	def := settings.DefaultSettings()
	shop := shopContext{
		ShopName:           def.ShopName,
		Tagline:            def.Tagline,
		WhatsappNumber:     def.WhatsappNumber,
		PhoneNumber:        def.PhoneNumber,
		Address:            strings.TrimSpace(fmt.Sprintf("%s, %s, %s, %s", def.AddressStreet, def.AddressCity, def.AddressRegion, def.AddressCountry)),
		OpeningHours:       def.OpeningHours,
		OfferItems:         def.OfferItems,
		LensOptions:        def.LensOptions,
		ShowVirtualTryOn:   def.ShowVirtualTryOn,
		ShowAiAssistant:    def.ShowAiAssistant,
		ShowCustomerPortal: def.ShowCustomerPortal,
		ShowOnlineOrdering: def.ShowOnlineOrdering,
		ShowAppointments:   def.ShowAppointments,
		AiBusinessNotes:    def.AiBusinessNotes,
	}

	var street, city, region, country, lensJson string
	var offerItems []string
	err := s.pool.QueryRow(ctx, `
		SELECT shop_name, tagline, whatsapp_number, phone_number,
		       address_street, address_city, address_region, address_country,
		       opening_hours, offer_items, lens_options_json,
		       show_virtual_try_on, show_ai_assistant, ai_business_notes,
		       show_customer_portal, show_online_ordering, show_appointments
		FROM site_settings WHERE id = 1 LIMIT 1`).
		Scan(
			&shop.ShopName, &shop.Tagline, &shop.WhatsappNumber, &shop.PhoneNumber,
			&street, &city, &region, &country,
			&shop.OpeningHours, &offerItems, &lensJson,
			&shop.ShowVirtualTryOn, &shop.ShowAiAssistant, &shop.AiBusinessNotes,
			&shop.ShowCustomerPortal, &shop.ShowOnlineOrdering, &shop.ShowAppointments,
		)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return shop, err
	}
	if err == nil {
		var addrParts []string
		for _, p := range []string{street, city, region, country} {
			if t := strings.TrimSpace(p); t != "" {
				addrParts = append(addrParts, t)
			}
		}
		if len(addrParts) > 0 {
			shop.Address = strings.Join(addrParts, ", ")
		}
		if len(offerItems) > 0 {
			shop.OfferItems = offerItems
		}
		var parsedLens []settings.LensOption
		if lensJson != "" && json.Unmarshal([]byte(lensJson), &parsedLens) == nil && len(parsedLens) > 0 {
			shop.LensOptions = parsedLens
		}
	}

	rows, err := s.pool.Query(ctx, `
		SELECT p.slug, p.name, p.brand, p.category, p.gender, p.frame_shape,
		       p.material, p.color, p.price, p.description,
		       COALESCE((SELECT pi.path FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position LIMIT 1), '')
		FROM products p
		WHERE p.in_stock = true
		ORDER BY p.featured DESC, p.sort_order ASC, p.created_at DESC
		LIMIT 60`)
	if err != nil {
		return shop, err
	}
	defer rows.Close()

	for rows.Next() {
		var item catalogItem
		var price *int32
		if scanErr := rows.Scan(
			&item.Slug, &item.Name, &item.Brand, &item.Category, &item.Gender,
			&item.FrameShape, &item.Material, &item.Color, &price, &item.Description, &item.Image,
		); scanErr != nil {
			return shop, scanErr
		}
		item.Price = price
		shop.Catalog = append(shop.Catalog, item)
	}
	return shop, rows.Err()
}

func buildSystemPrompt(shop shopContext) string {
	var b strings.Builder
	fmt.Fprintf(&b, "You are the Optical Stylist & Concierge for %s (%s).\n", shop.ShopName, shop.Tagline)
	fmt.Fprintf(&b, "Shop address: %s | Opening hours: %s | WhatsApp: +%s\n", shop.Address, shop.OpeningHours, shop.WhatsappNumber)
	b.WriteString("Services:\n")
	for _, item := range shop.OfferItems {
		fmt.Fprintf(&b, "- %s\n", item)
	}
	if len(shop.LensOptions) > 0 {
		b.WriteString("Available Prescription Lens Packages & Starting Prices:\n")
		for _, l := range shop.LensOptions {
			fmt.Fprintf(&b, "- %s (%s): %s [%s]\n", l.Title, l.Badge, l.Description, l.PriceHint)
		}
	}
	if notes := strings.TrimSpace(shop.AiBusinessNotes); notes != "" {
		fmt.Fprintf(&b, "Shop Policies & FAQ Notes:\n%s\n", notes)
	}
	b.WriteString("In-Stock Frames Catalog (ONLY recommend frames from this exact list):\n")
	if len(shop.Catalog) == 0 {
		b.WriteString("(No in-stock frames currently loaded.)\n")
	} else {
		for _, p := range shop.Catalog {
			priceStr := "Price on request"
			if p.Price != nil {
				priceStr = fmt.Sprintf("PKR %d", *p.Price)
			}
			desc := strings.TrimSpace(p.Description)
			if len([]rune(desc)) > 110 {
				desc = string([]rune(desc)[:110]) + "..."
			}
			fmt.Fprintf(&b, "- slug=%s | name=%s | brand=%s | category=%s | gender=%s | shape=%s | material=%s | color=%s | price=%s | %s\n",
				p.Slug, p.Name, p.Brand, p.Category, p.Gender, p.FrameShape, p.Material, p.Color, priceStr, desc)
		}
	}

	b.WriteString("\nInstructions:\n")
	b.WriteString("1. Answer the customer concisely in 2-4 helpful sentences in plain text (no markdown headings).\n")
	b.WriteString("2. STRICTLY use only products, prices, lens options, and shop facts listed above. Never invent frame names, discounts, or policies not stated.\n")
	b.WriteString("3. If asked about delivery, returns, eye-testing slots, or anything not covered above, politely suggest messaging the optician on WhatsApp.\n")
	b.WriteString("4. Return valid JSON ONLY with keys {\"reply\": string, \"recommended_slugs\": string[]}. Include up to 2 exact slugs from the catalog only when recommending frames.\n")
	if !shop.ShowVirtualTryOn {
		b.WriteString("5. Virtual face try-on is currently turned OFF — do not claim the site has a webcam/face try-on mirror; mention the 2.6x optical loupe zoom on each product page or visiting the shop.\n")
	} else {
		b.WriteString("5. Visitors can try frames on with the Virtual Mirror on product pages.\n")
	}
	if !shop.ShowCustomerPortal || !shop.ShowAppointments {
		b.WriteString("6. The shop operates on a walk-in / first-come, first-served basis and online appointment booking is turned OFF — never tell visitors to book an appointment slot online; invite them to walk in during opening hours or message WhatsApp.\n")
	} else {
		b.WriteString("6. Visitors can book an in-store eye test or frame fitting slot in the Client Portal (/account).\n")
	}
	if !shop.ShowCustomerPortal || !shop.ShowOnlineOrdering {
		b.WriteString("7. Online bag checkout is currently turned OFF — direct customers to order via WhatsApp or visit the shop in person.\n")
	}
	return b.String()
}

func filterRecommendations(slugs []string, catalog []catalogItem) []CardDTO {
	if len(slugs) == 0 || len(catalog) == 0 {
		return nil
	}
	bySlug := make(map[string]catalogItem, len(catalog))
	for _, p := range catalog {
		bySlug[p.Slug] = p
	}
	seen := make(map[string]bool, 2)
	cards := make([]CardDTO, 0, 2)
	for _, rawSlug := range slugs {
		slug := strings.TrimSpace(rawSlug)
		item, ok := bySlug[slug]
		if !ok || seen[slug] {
			continue
		}
		seen[slug] = true
		cards = append(cards, toCardDTO(item))
		if len(cards) >= 2 {
			break
		}
	}
	return cards
}

func toCardDTO(p catalogItem) CardDTO {
	price := "Inquire"
	if p.Price != nil {
		price = fmt.Sprintf("PKR %d", *p.Price)
	}
	img := p.Image
	if img == "" {
		img = "/images/products/aviator-gold.jpg"
	}
	return CardDTO{
		Slug:  p.Slug,
		Name:  p.Name,
		Shape: p.FrameShape,
		Price: price,
		Image: img,
	}
}

func fallbackReply(query string, shop shopContext) (string, []CardDTO) {
	q := strings.ToLower(query)

	pickByShapes := func(shapes ...string) []CardDTO {
		out := make([]CardDTO, 0, 2)
		for _, p := range shop.Catalog {
			for _, s := range shapes {
				if strings.EqualFold(p.FrameShape, s) {
					out = append(out, toCardDTO(p))
					break
				}
			}
			if len(out) >= 2 {
				break
			}
		}
		if len(out) == 0 {
			for i := 0; i < len(shop.Catalog) && i < 2; i++ {
				out = append(out, toCardDTO(shop.Catalog[i]))
			}
		}
		return out
	}

	if strings.Contains(q, "round") {
		return "For a Round face, angular frames like Rectangle, Wayfarer, or Cat-Eye add clean definition. Here are matching frames from our current catalog:", pickByShapes("rectangle", "wayfarer", "cat-eye")
	}
	if strings.Contains(q, "square") || strings.Contains(q, "angular") {
		return "For a Square jawline, softer silhouettes like Round, Oval, or Aviator balance sharp angles naturally:", pickByShapes("round", "oval", "aviator")
	}
	if strings.Contains(q, "sun") || strings.Contains(q, "aviator") || strings.Contains(q, "shade") {
		var suns []CardDTO
		for _, p := range shop.Catalog {
			if strings.EqualFold(p.Category, "sunglasses") || strings.EqualFold(p.FrameShape, "aviator") {
				suns = append(suns, toCardDTO(p))
				if len(suns) >= 2 {
					break
				}
			}
		}
		return "Here are sunglasses currently available in our catalog (also customizable with prescription sun lenses):", suns
	}
	if strings.Contains(q, "lens") || strings.Contains(q, "blue") || strings.Contains(q, "rx") || strings.Contains(q, "prescription") {
		var lines []string
		for _, l := range shop.LensOptions {
			lines = append(lines, fmt.Sprintf("• %s (%s): %s", l.Title, l.PriceHint, l.Description))
		}
		return "Our optical lab offers:\n" + strings.Join(lines, "\n"), nil
	}
	if strings.Contains(q, "hour") || strings.Contains(q, "time") || strings.Contains(q, "where") || strings.Contains(q, "location") || strings.Contains(q, "address") || strings.Contains(q, "deliver") {
		msg := fmt.Sprintf("We're located at %s and open %s.", shop.Address, shop.OpeningHours)
		if notes := strings.TrimSpace(shop.AiBusinessNotes); notes != "" {
			msg += " " + notes
		} else {
			msg += " Message us on WhatsApp for delivery details or prescription help!"
		}
		return msg, nil
	}

	var top []CardDTO
	for i := 0; i < len(shop.Catalog) && i < 2; i++ {
		top = append(top, toCardDTO(shop.Catalog[i]))
	}
	return fmt.Sprintf("I can help you browse %s frames, check lens packages, or confirm shop hours (%s). For custom orders or delivery details, tap WhatsApp below:", shop.ShopName, shop.OpeningHours), top
}

func (s *Service) clientIP(r *http.Request) string {
	if s.trustProxy {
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

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
