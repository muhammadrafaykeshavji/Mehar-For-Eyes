package customer

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestNormalizeEmail(t *testing.T) {
	cases := []struct {
		in   string
		want string
		ok   bool
	}{
		{"  Ali.Khan@Example.COM ", "ali.khan@example.com", true},
		{"bad-email", "", false},
		{"no-tld@localhost", "", false},
		{"", "", false},
		{"User <user@example.com>", "", false},
	}
	for _, tc := range cases {
		got, ok := normalizeEmail(tc.in)
		if ok != tc.ok || got != tc.want {
			t.Errorf("normalizeEmail(%q) = (%q, %v), want (%q, %v)", tc.in, got, ok, tc.want, tc.ok)
		}
	}
}

func TestValidatePassword(t *testing.T) {
	if err := validatePassword("short"); err == nil {
		t.Fatal("expected error for short password")
	}
	if err := validatePassword(strings.Repeat("a", 129)); err == nil {
		t.Fatal("expected error for overlong password")
	}
	if err := validatePassword("MeharClient2026!"); err != nil {
		t.Fatalf("unexpected error for valid password: %v", err)
	}
}

func TestGenerateOrderNumber(t *testing.T) {
	ts := time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC)
	num := generateOrderNumber(ts)
	if !strings.HasPrefix(num, "MFE-20261128-") || len(num) != len("MFE-20261128-XXXX") {
		t.Fatalf("unexpected order number format: %q", num)
	}
}

func TestValidationMaps(t *testing.T) {
	for _, st := range []string{"pending", "confirmed", "in_lab", "ready", "delivered", "cancelled"} {
		if !validOrderStatuses[st] {
			t.Errorf("expected %q to be valid order status", st)
		}
	}
	if validOrderStatuses["shipped"] {
		t.Error("did not expect unknown status to be valid")
	}
	for _, svc := range []string{"eye_test", "frame_fitting", "lens_consultation", "frame_adjustment"} {
		if !validServiceTypes[svc] {
			t.Errorf("expected %q to be valid service type", svc)
		}
	}
}

func TestRequireCustomerRejectsMissingCookie(t *testing.T) {
	svc := NewService(nil, Config{})
	called := false
	handler := svc.RequireCustomer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
		w.WriteHeader(http.StatusOK)
	}))

	req := httptest.NewRequest(http.MethodGet, "/api/customer/me", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", rec.Code)
	}
	if called {
		t.Fatal("expected next handler not to be called without cookie")
	}
}

func TestParseLensHintPrice(t *testing.T) {
	cases := []struct {
		hint string
		want int
	}{
		{"Included", 0},
		{"Free with frame", 0},
		{"From PKR 2,500", 2500},
		{"+Rs 4,500", 4500},
		{"Quote on WhatsApp", 0},
		{"", 0},
	}
	for _, tc := range cases {
		if got := parseLensHintPrice(tc.hint); got != tc.want {
			t.Errorf("parseLensHintPrice(%q) = %d, want %d", tc.hint, got, tc.want)
		}
	}
}

func TestIsPastKarachiDate(t *testing.T) {
	// 2026-11-27 20:00 UTC is 2026-11-28 01:00 PKT
	now := time.Date(2026, 11, 27, 20, 0, 0, 0, time.UTC)
	if !isPastKarachiDate("2026-11-27", now) {
		t.Fatal("expected 2026-11-27 to be past when PKT date is 2026-11-28")
	}
	if isPastKarachiDate("2026-11-28", now) {
		t.Fatal("expected 2026-11-28 (today in PKT) to be allowed")
	}
	if isPastKarachiDate("2026-11-29", now) {
		t.Fatal("expected 2026-11-29 (tomorrow in PKT) to be allowed")
	}
}

func TestFeatureFlagsDefaultsAndCreateAppointmentGuard(t *testing.T) {
	svc := NewService(nil, Config{})
	portal, ordering, appointments := svc.featureFlags(context.Background())
	if !portal || !ordering || appointments {
		t.Fatalf("expected (true, true, false), got (%v, %v, %v)", portal, ordering, appointments)
	}

	req := httptest.NewRequest(http.MethodPost, "/api/customer/appointments", strings.NewReader(`{}`))
	ctx := context.WithValue(req.Context(), customerCtxKey, CustomerDTO{ID: uuid.New()})
	rec := httptest.NewRecorder()
	svc.CreateAppointment(rec, req.WithContext(ctx))

	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 when appointments disabled, got %d: %s", rec.Code, rec.Body.String())
	}
}

func TestNormalizeTrackingPhone(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"0300-1234567", "923001234567"},
		{"+92 300 1234567", "923001234567"},
		{"00923001234567", "923001234567"},
		{"923001234567", "923001234567"},
		{"3001234567", "923001234567"},
		{"300-123-4567", "923001234567"},
		{"  0321 9876543 ", "923219876543"},
		{"", ""},
	}
	for _, tc := range cases {
		if got := normalizeTrackingPhone(tc.in); got != tc.want {
			t.Errorf("normalizeTrackingPhone(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestPaymentMethodsAndStatuses(t *testing.T) {
	for _, pm := range []string{"cod", "bank_transfer", "pay_at_shop", "whatsapp_confirm"} {
		if !validPaymentMethods[pm] {
			t.Errorf("expected %q to be valid payment method", pm)
		}
	}
	for _, ps := range []string{"cod", "pending", "receipt_uploaded", "verified"} {
		if !validPaymentStatuses[ps] {
			t.Errorf("expected %q to be valid payment status", ps)
		}
	}
	if validPaymentStatuses["paid_fake"] {
		t.Error("expected unknown payment status to be invalid")
	}
}

func TestValidateCreateOrderRequestGuestRules(t *testing.T) {
	baseItem := struct {
		ProductID   string `json:"productId"`
		LensPackage string `json:"lensPackage"`
		Quantity    int    `json:"quantity"`
	}{
		ProductID:   uuid.New().String(),
		LensPackage: "Frame Only (Demo Lenses)",
		Quantity:    1,
	}

	// Valid guest bank_transfer with street address (no email required)
	req := createOrderRequest{
		CustomerName:    "Ali Raza",
		CustomerPhone:   "0300-1234567",
		ShippingAddress: "House 12, Block 6, PECHS",
		PaymentMethod:   "bank_transfer",
		Items: []struct {
			ProductID   string `json:"productId"`
			LensPackage string `json:"lensPackage"`
			Quantity    int    `json:"quantity"`
		}{baseItem},
	}
	if _, _, _, _, city, pm, err := validateCreateOrderRequest(&req, false); err != nil {
		t.Fatalf("expected valid guest bank_transfer order, got %v", err)
	} else if city != "Karachi" || pm != "bank_transfer" {
		t.Fatalf("unexpected defaults: city=%q pm=%q", city, pm)
	}

	// bank_transfer requires street address
	bankNoAddr := req
	bankNoAddr.ShippingAddress = ""
	if _, _, _, _, _, _, err := validateCreateOrderRequest(&bankNoAddr, false); err == nil {
		t.Fatal("expected bank_transfer without shippingAddress to fail")
	}

	// pay_at_shop allows empty street address
	pickupNoAddr := req
	pickupNoAddr.PaymentMethod = "pay_at_shop"
	pickupNoAddr.ShippingAddress = ""
	if _, _, _, _, _, _, err := validateCreateOrderRequest(&pickupNoAddr, false); err != nil {
		t.Fatalf("expected pay_at_shop without shippingAddress to succeed, got %v", err)
	}

	// COD requires street address
	codNoAddr := req
	codNoAddr.PaymentMethod = "cod"
	codNoAddr.ShippingAddress = ""
	if _, _, _, _, _, _, err := validateCreateOrderRequest(&codNoAddr, false); err == nil {
		t.Fatal("expected COD without shippingAddress to fail")
	}

	// Invalid/short phone numbers rejected; 10-digit 3XXXXXXXXX accepted
	for _, badPhone := range []string{"12345", "0300", "abc"} {
		badPhoneReq := req
		badPhoneReq.CustomerPhone = badPhone
		if _, _, _, _, _, _, err := validateCreateOrderRequest(&badPhoneReq, false); err == nil {
			t.Fatalf("expected short/invalid phone %q to fail", badPhone)
		}
	}
	shortPK := req
	shortPK.CustomerPhone = "3001234567"
	if _, _, _, _, _, _, err := validateCreateOrderRequest(&shortPK, false); err != nil {
		t.Fatalf("expected 10-digit 3001234567 phone to succeed, got %v", err)
	}

	// Guest cannot reference saved prescriptionId
	guestRx := req
	guestRx.PrescriptionID = uuid.New().String()
	if _, _, _, _, _, _, err := validateCreateOrderRequest(&guestRx, false); err == nil {
		t.Fatal("expected guest with prescriptionId to fail")
	}

	// Invalid optional email rejected
	badEmail := req
	badEmail.CustomerEmail = "not-an-email"
	if _, _, _, _, _, _, err := validateCreateOrderRequest(&badEmail, false); err == nil {
		t.Fatal("expected invalid guest email to fail")
	}

	// Manual prescription validation
	badManual := &manualPrescriptionInput{OdSph: strings.Repeat("1", 25)}
	if _, _, err := validateManualPrescription(badManual); err == nil {
		t.Fatal("expected overlong manual rx field to fail")
	}
	okBytes, hasAny, err := validateManualPrescription(&manualPrescriptionInput{OdSph: "-1.50", PD: "63"})
	if err != nil || !hasAny || !strings.Contains(string(okBytes), "Manual Prescription") {
		t.Fatalf("expected valid manual rx snapshot, got bytes=%s hasAny=%v err=%v", string(okBytes), hasAny, err)
	}
}

func TestTrackOrderRejectsEmptyFields(t *testing.T) {
	svc := NewService(nil, Config{})
	req := httptest.NewRequest(http.MethodPost, "/api/orders/track", strings.NewReader(`{"orderNumber":"","phone":""}`))
	rec := httptest.NewRecorder()
	svc.TrackOrder(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for empty track payload, got %d: %s", rec.Code, rec.Body.String())
	}
}
