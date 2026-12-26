package settings

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"mehar/backend/internal/db/sqlcgen"
)

type fakeStore struct {
	row sqlcgen.SiteSetting
}

func (f *fakeStore) GetSiteSettings(_ context.Context) (sqlcgen.SiteSetting, error) {
	return f.row, nil
}

func (f *fakeStore) UpsertSiteSettings(_ context.Context, arg sqlcgen.UpsertSiteSettingsParams) (sqlcgen.SiteSetting, error) {
	f.row = sqlcgen.SiteSetting{
		ID:                    1,
		ShopName:              arg.ShopName,
		Tagline:               arg.Tagline,
		MetaDescription:       arg.MetaDescription,
		WhatsappNumber:        arg.WhatsappNumber,
		PhoneNumber:           arg.PhoneNumber,
		AddressStreet:         arg.AddressStreet,
		AddressCity:           arg.AddressCity,
		AddressRegion:         arg.AddressRegion,
		AddressCountry:        arg.AddressCountry,
		OpeningHours:          arg.OpeningHours,
		MapEmbedUrl:           arg.MapEmbedUrl,
		MapCaption:            arg.MapCaption,
		HeroTitle:             arg.HeroTitle,
		HeroSubtitle:          arg.HeroSubtitle,
		HeroPrimaryCta:        arg.HeroPrimaryCta,
		HeroSecondaryCta:      arg.HeroSecondaryCta,
		FeaturedHeading:       arg.FeaturedHeading,
		FeaturedSubheading:    arg.FeaturedSubheading,
		CategoriesHeading:     arg.CategoriesHeading,
		CategoriesSubheading:  arg.CategoriesSubheading,
		WhyHeading:            arg.WhyHeading,
		WhyPoint1:             arg.WhyPoint1,
		WhyPoint2:             arg.WhyPoint2,
		WhyPoint3:             arg.WhyPoint3,
		VisitHeading:          arg.VisitHeading,
		CollectionHeading:     arg.CollectionHeading,
		CollectionSubtitle:    arg.CollectionSubtitle,
		AboutHeading:          arg.AboutHeading,
		AboutIntro:            arg.AboutIntro,
		StoryHeading:          arg.StoryHeading,
		StoryParagraph1:       arg.StoryParagraph1,
		StoryParagraph2:       arg.StoryParagraph2,
		OfferHeading:          arg.OfferHeading,
		OfferItems:            arg.OfferItems,
		ThemePreset:           arg.ThemePreset,
		HeroLayout:            arg.HeroLayout,
		CardStyle:             arg.CardStyle,
		AdminTheme:            arg.AdminTheme,
		BgColor:               arg.BgColor,
		SurfaceColor:          arg.SurfaceColor,
		TextColor:             arg.TextColor,
		AccentColor:           arg.AccentColor,
		HeroImageUrl:          arg.HeroImageUrl,
		HeroBadge:             arg.HeroBadge,
		AnnouncementEnabled:   arg.AnnouncementEnabled,
		AnnouncementText:      arg.AnnouncementText,
		ShowFaceShapeGuide:    arg.ShowFaceShapeGuide,
		FaceShapeHeading:      arg.FaceShapeHeading,
		FaceShapeSubtitle:     arg.FaceShapeSubtitle,
		ShowLensGuide:         arg.ShowLensGuide,
		LensGuideHeading:      arg.LensGuideHeading,
		LensGuideSubtitle:     arg.LensGuideSubtitle,
		LensOptionsJson:       arg.LensOptionsJson,
		ShowVirtualTryOn:      arg.ShowVirtualTryOn,
		HeroSlidesJson:        arg.HeroSlidesJson,
		ShowAiAssistant:       arg.ShowAiAssistant,
		AiBusinessNotes:       arg.AiBusinessNotes,
		ShowCustomerPortal:    arg.ShowCustomerPortal,
		ShowOnlineOrdering:    arg.ShowOnlineOrdering,
		ShowAppointments:      arg.ShowAppointments,
		ShowWallpaperSwitcher: arg.ShowWallpaperSwitcher,
		ShowLensesTab:         arg.ShowLensesTab,
		ShowGalleryTab:        arg.ShowGalleryTab,
		ShowMedicinesTab:      arg.ShowMedicinesTab,
		BankName:              arg.BankName,
		BankAccountTitle:      arg.BankAccountTitle,
		BankAccountNumber:     arg.BankAccountNumber,
		WalletProvider:        arg.WalletProvider,
		WalletAccountTitle:    arg.WalletAccountTitle,
		WalletNumber:          arg.WalletNumber,
		RxAdvanceNote:         arg.RxAdvanceNote,
		UpdatedAt:             pgtype.Timestamptz{Time: time.Now().UTC(), Valid: true},
	}
	return f.row, nil
}

func TestNormalizePhone(t *testing.T) {
	cases := []struct {
		in      string
		want    string
		wantErr bool
	}{
		{"923001234567", "923001234567", false},
		{"+92 300 1234567", "923001234567", false},
		{"0300-1234567", "923001234567", false},
		{"00923001234567", "923001234567", false},
		{"", "", false},
		{"12345", "", true},
	}
	for _, tc := range cases {
		got, err := NormalizePhone(tc.in)
		if (err != nil) != tc.wantErr {
			t.Fatalf("NormalizePhone(%q) err=%v, wantErr=%v", tc.in, err, tc.wantErr)
		}
		if got != tc.want {
			t.Fatalf("NormalizePhone(%q)=%q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestNormalizeMapEmbedURL(t *testing.T) {
	url, err := NormalizeMapEmbedURL(`<iframe src="https://www.google.com/maps/embed?pb=!1m18" width="600"></iframe>`)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if url != "https://www.google.com/maps/embed?pb=!1m18" {
		t.Fatalf("got %q", url)
	}

	if _, err := NormalizeMapEmbedURL("https://evil.example.com/embed"); err == nil {
		t.Fatal("expected error for untrusted host")
	}
}

func TestUpdateAndGetSettings(t *testing.T) {
	store := &fakeStore{}
	svc := NewService(store)

	def := DefaultSettings()
	in := Input{
		ShopName:             "Mehar Opticals",
		Tagline:              def.Tagline,
		MetaDescription:      def.MetaDescription,
		WhatsappNumber:       "0321-7654321",
		PhoneNumber:          "",
		AddressStreet:        "MM Alam Road",
		AddressCity:          "Lahore",
		AddressRegion:        "Punjab",
		AddressCountry:       "PK",
		OpeningHours:         "Mon–Sat, 10:30 AM – 9:30 PM",
		MapEmbedUrl:          "https://www.google.com/maps/embed?pb=!1m14",
		MapCaption:           def.MapCaption,
		HeroTitle:            "Mehar Opticals",
		HeroSubtitle:         def.HeroSubtitle,
		HeroPrimaryCta:       def.HeroPrimaryCta,
		HeroSecondaryCta:     def.HeroSecondaryCta,
		FeaturedHeading:      def.FeaturedHeading,
		FeaturedSubheading:   def.FeaturedSubheading,
		CategoriesHeading:    def.CategoriesHeading,
		CategoriesSubheading: def.CategoriesSubheading,
		WhyHeading:           def.WhyHeading,
		WhyPoint1:            def.WhyPoint1,
		WhyPoint2:            def.WhyPoint2,
		WhyPoint3:            def.WhyPoint3,
		VisitHeading:         def.VisitHeading,
		CollectionHeading:    def.CollectionHeading,
		CollectionSubtitle:   def.CollectionSubtitle,
		AboutHeading:         def.AboutHeading,
		AboutIntro:           def.AboutIntro,
		StoryHeading:         def.StoryHeading,
		StoryParagraph1:      def.StoryParagraph1,
		StoryParagraph2:      def.StoryParagraph2,
		OfferHeading:         def.OfferHeading,
		OfferItems:           def.OfferItems,
		ThemePreset:          "dark_luxury",
		HeroLayout:           "cinematic",
		CardStyle:            "glass",
		AdminTheme:           "dark_slate",
		BgColor:              "#0B0D11",
		SurfaceColor:         "#141820",
		TextColor:            "#F5F2EB",
		AccentColor:          "#C9A46A",
	}

	body, _ := json.Marshal(in)
	req := httptest.NewRequest(http.MethodPut, "/api/admin/settings", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	svc.Update(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	var out Response
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if out.WhatsappNumber != "923217654321" || out.ThemePreset != "dark_luxury" || out.HeroLayout != "cinematic" || out.ShowVirtualTryOn || !out.ShowAiAssistant || !out.ShowCustomerPortal || !out.ShowOnlineOrdering || out.ShowAppointments || out.ShowWallpaperSwitcher {
		t.Fatalf("unexpected output: %+v", out)
	}
	if len(out.HeroSlides) != 1 || len(out.HeroSlides[0].Pins) != 3 {
		t.Fatalf("expected default hero slide with 3 pins, got %+v", out.HeroSlides)
	}

	enable := true
	disableAI := false
	disablePortal := false
	disableOrdering := false
	in.ShowVirtualTryOn = &enable
	in.ShowAiAssistant = &disableAI
	in.ShowCustomerPortal = &disablePortal
	in.ShowOnlineOrdering = &disableOrdering
	in.ShowAppointments = &enable
	in.ShowWallpaperSwitcher = &enable
	in.AiBusinessNotes = "Free home delivery across Lahore over Rs 5,000."
	in.HeroSlides = []HeroSlide{
		{
			ID:          "s1",
			ImageUrl:    "/uploads/site/hero-1.webp",
			HeaderTitle: "SUMMER LOOKBOOK",
			HeaderBadge: "LIMITED",
			ShowPins:    true,
			Pins: []HeroPin{
				{
					ID:       "p1",
					ShortTab: "Rim",
					Label:    "Acetate Rim",
					LoupeTag: "RIM // 6MM",
					Detail:   "Italian acetate front.",
					X:        2,
					Y:        99,
				},
			},
		},
		{
			ID:          "s2",
			ImageUrl:    "/images/editorial/hero-campaign.jpg",
			HeaderTitle: "CLEAN SLIDE",
			ShowPins:    false,
			Pins:        []HeroPin{},
		},
	}
	lensesOff := false
	galleryOn := true
	medicinesOn := true
	in.ShowLensesTab = &lensesOff
	in.ShowGalleryTab = &galleryOn
	in.ShowMedicinesTab = &medicinesOn
	in.BankName = "Meezan Bank"
	in.BankAccountTitle = "Mehar for Eyes"
	in.BankAccountNumber = "PK00MEZN0001234567890123"
	in.WalletProvider = "Easypaisa"
	in.WalletAccountTitle = "Mehar Optical"
	in.WalletNumber = "0321-3763432"
	in.RxAdvanceNote = "50% advance applies on custom prescription lenses."
	body2, _ := json.Marshal(in)
	req2 := httptest.NewRequest(http.MethodPut, "/api/admin/settings", bytes.NewReader(body2))
	rec2 := httptest.NewRecorder()
	svc.Update(rec2, req2)
	if rec2.Code != http.StatusOK {
		t.Fatalf("expected 200 on toggle enable, got %d: %s", rec2.Code, rec2.Body.String())
	}
	var out2 Response
	if err := json.Unmarshal(rec2.Body.Bytes(), &out2); err != nil {
		t.Fatalf("unmarshal 2: %v", err)
	}
	if !out2.ShowVirtualTryOn || out2.ShowAiAssistant || out2.AiBusinessNotes != "Free home delivery across Lahore over Rs 5,000." || out2.ShowCustomerPortal || out2.ShowOnlineOrdering || !out2.ShowAppointments || !out2.ShowWallpaperSwitcher || out2.ShowLensesTab || !out2.ShowGalleryTab || !out2.ShowMedicinesTab {
		t.Fatalf("expected toggles updated cleanly, got %+v", out2)
	}
	if out2.BankName != "Meezan Bank" || out2.WalletProvider != "Easypaisa" || out2.WalletNumber != "0321-3763432" || out2.RxAdvanceNote != "50% advance applies on custom prescription lenses." {
		t.Fatalf("expected payment settings round-trip, got %+v", out2)
	}

	inBadPay := in
	inBadPay.BankAccountNumber = "0123456789012345678901234567890123456789012345678901234567890123456789012345678901"
	badPayBody, _ := json.Marshal(inBadPay)
	badPayReq := httptest.NewRequest(http.MethodPut, "/api/admin/settings", bytes.NewReader(badPayBody))
	badPayRec := httptest.NewRecorder()
	svc.Update(badPayRec, badPayReq)
	if badPayRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for overlong bank_account_number, got %d", badPayRec.Code)
	}
	if len(out2.HeroSlides) != 2 || out2.HeroSlides[1].ShowPins {
		t.Fatalf("expected 2 slides with second show_pins=false, got %+v", out2.HeroSlides)
	}
	if out2.HeroSlides[0].Pins[0].X != 5 || out2.HeroSlides[0].Pins[0].Y != 95 {
		t.Fatalf("expected clamped coordinates (5,95), got (%v,%v)", out2.HeroSlides[0].Pins[0].X, out2.HeroSlides[0].Pins[0].Y)
	}

	inBad := in
	inBad.HeroSlides = []HeroSlide{{ImageUrl: "https://evil.example/img.jpg"}}
	badBody, _ := json.Marshal(inBad)
	badReq := httptest.NewRequest(http.MethodPut, "/api/admin/settings", bytes.NewReader(badBody))
	badRec := httptest.NewRecorder()
	svc.Update(badRec, badReq)
	if badRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for external slide URL, got %d", badRec.Code)
	}

	inBad2 := in
	inBad2.HeroSlides = []HeroSlide{{ImageUrl: "/uploads/../secret.jpg"}}
	badBody2, _ := json.Marshal(inBad2)
	badReq2 := httptest.NewRequest(http.MethodPut, "/api/admin/settings", bytes.NewReader(badBody2))
	badRec2 := httptest.NewRecorder()
	svc.Update(badRec2, badReq2)
	if badRec2.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for traversal slide URL, got %d", badRec2.Code)
	}
}
