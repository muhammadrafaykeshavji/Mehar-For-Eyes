package customer

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"mehar/backend/internal/images"
	"mehar/backend/internal/settings"
)

// --- Wishlist ---

type WishlistItemDTO struct {
	ProductID     uuid.UUID `json:"productId"`
	Slug          string    `json:"slug"`
	Name          string    `json:"name"`
	Brand         string    `json:"brand"`
	Category      string    `json:"category"`
	FrameShape    string    `json:"frameShape"`
	Color         string    `json:"color"`
	Price         *int32    `json:"price,omitempty"`
	InStock       bool      `json:"inStock"`
	StockQuantity *int32    `json:"stockQuantity,omitempty"`
	Image         string    `json:"image"`
	SavedAt       time.Time `json:"savedAt"`
}

func (s *Service) ListWishlist(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	rows, err := s.pool.Query(r.Context(), `
		SELECT
			p.id, p.slug, p.name, p.brand, p.category, p.frame_shape, p.color,
			p.price, p.in_stock, p.stock_quantity,
			COALESCE((SELECT pi.path FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position ASC LIMIT 1), '') AS image,
			w.created_at
		FROM customer_wishlist w
		JOIN products p ON p.id = w.product_id
		WHERE w.customer_id = $1
		ORDER BY w.created_at DESC
	`, cust.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load wishlist")
		return
	}
	defer rows.Close()

	items := make([]WishlistItemDTO, 0)
	productIDs := make([]string, 0)
	for rows.Next() {
		var item WishlistItemDTO
		if err := rows.Scan(
			&item.ProductID, &item.Slug, &item.Name, &item.Brand,
			&item.Category, &item.FrameShape, &item.Color,
			&item.Price, &item.InStock, &item.StockQuantity, &item.Image, &item.SavedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "could not read wishlist")
			return
		}
		items = append(items, item)
		productIDs = append(productIDs, item.ProductID.String())
	}
	if err := rows.Err(); err != nil {
		writeError(w, http.StatusInternalServerError, "could not load wishlist")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"items":      items,
		"productIds": productIDs,
	})
}

func (s *Service) AddWishlist(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	productID, err := uuid.Parse(chi.URLParam(r, "productId"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid product id")
		return
	}

	var exists bool
	if err := s.pool.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM products WHERE id = $1)`, productID).Scan(&exists); err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	if !exists {
		writeError(w, http.StatusNotFound, "product not found")
		return
	}

	if _, err := s.pool.Exec(r.Context(), `
		INSERT INTO customer_wishlist (customer_id, product_id)
		VALUES ($1, $2)
		ON CONFLICT DO NOTHING
	`, cust.ID, productID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not save to wishlist")
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "saved"})
}

func (s *Service) RemoveWishlist(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	productID, err := uuid.Parse(chi.URLParam(r, "productId"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid product id")
		return
	}

	if _, err := s.pool.Exec(r.Context(), `
		DELETE FROM customer_wishlist WHERE customer_id = $1 AND product_id = $2
	`, cust.ID, productID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not remove from wishlist")
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "removed"})
}

// --- Prescriptions (Rx Vault) ---

type PrescriptionDTO struct {
	ID        uuid.UUID `json:"id"`
	Label     string    `json:"label"`
	OdSph     string    `json:"odSph"`
	OdCyl     string    `json:"odCyl"`
	OdAxis    string    `json:"odAxis"`
	OdAdd     string    `json:"odAdd"`
	OsSph     string    `json:"osSph"`
	OsCyl     string    `json:"osCyl"`
	OsAxis    string    `json:"osAxis"`
	OsAdd     string    `json:"osAdd"`
	PD        string    `json:"pd"`
	Notes     string    `json:"notes"`
	IsDefault bool      `json:"isDefault"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type prescriptionInput struct {
	Label     string `json:"label"`
	OdSph     string `json:"odSph"`
	OdCyl     string `json:"odCyl"`
	OdAxis    string `json:"odAxis"`
	OdAdd     string `json:"odAdd"`
	OsSph     string `json:"osSph"`
	OsCyl     string `json:"osCyl"`
	OsAxis    string `json:"osAxis"`
	OsAdd     string `json:"osAdd"`
	PD        string `json:"pd"`
	Notes     string `json:"notes"`
	IsDefault bool   `json:"isDefault"`
}

func normalizePrescriptionInput(in *prescriptionInput) error {
	in.Label = strings.TrimSpace(in.Label)
	in.OdSph = strings.TrimSpace(in.OdSph)
	in.OdCyl = strings.TrimSpace(in.OdCyl)
	in.OdAxis = strings.TrimSpace(in.OdAxis)
	in.OdAdd = strings.TrimSpace(in.OdAdd)
	in.OsSph = strings.TrimSpace(in.OsSph)
	in.OsCyl = strings.TrimSpace(in.OsCyl)
	in.OsAxis = strings.TrimSpace(in.OsAxis)
	in.OsAdd = strings.TrimSpace(in.OsAdd)
	in.PD = strings.TrimSpace(in.PD)
	in.Notes = strings.TrimSpace(in.Notes)

	if len(in.Label) < 1 || len(in.Label) > 80 {
		return errors.New("prescription label is required (max 80 characters)")
	}
	for _, field := range []string{in.OdSph, in.OdCyl, in.OdAxis, in.OdAdd, in.OsSph, in.OsCyl, in.OsAxis, in.OsAdd, in.PD} {
		if len(field) > 24 {
			return errors.New("optical value exceeds max length")
		}
	}
	if len(in.Notes) > 600 {
		return errors.New("notes must be 600 characters or fewer")
	}
	return nil
}

func (s *Service) ListPrescriptions(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	rows, err := s.pool.Query(r.Context(), `
		SELECT id, label, od_sph, od_cyl, od_axis, od_add, os_sph, os_cyl, os_axis, os_add, pd, notes, is_default, created_at, updated_at
		FROM customer_prescriptions
		WHERE customer_id = $1
		ORDER BY is_default DESC, created_at DESC
	`, cust.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load prescriptions")
		return
	}
	defer rows.Close()

	list := make([]PrescriptionDTO, 0)
	for rows.Next() {
		var rx PrescriptionDTO
		if err := rows.Scan(
			&rx.ID, &rx.Label,
			&rx.OdSph, &rx.OdCyl, &rx.OdAxis, &rx.OdAdd,
			&rx.OsSph, &rx.OsCyl, &rx.OsAxis, &rx.OsAdd,
			&rx.PD, &rx.Notes, &rx.IsDefault, &rx.CreatedAt, &rx.UpdatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "could not read prescriptions")
			return
		}
		list = append(list, rx)
	}
	writeJSON(w, http.StatusOK, map[string]any{"prescriptions": list})
}

func (s *Service) CreatePrescription(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 8192)
	var in prescriptionInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := normalizePrescriptionInput(&in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	tx, err := s.pool.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	defer tx.Rollback(r.Context())

	if in.IsDefault {
		if _, err := tx.Exec(r.Context(), `UPDATE customer_prescriptions SET is_default = false WHERE customer_id = $1`, cust.ID); err != nil {
			writeError(w, http.StatusInternalServerError, "internal error")
			return
		}
	}

	var rx PrescriptionDTO
	err = tx.QueryRow(r.Context(), `
		INSERT INTO customer_prescriptions (
			customer_id, label, od_sph, od_cyl, od_axis, od_add,
			os_sph, os_cyl, os_axis, os_add, pd, notes, is_default
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
		RETURNING id, label, od_sph, od_cyl, od_axis, od_add, os_sph, os_cyl, os_axis, os_add, pd, notes, is_default, created_at, updated_at
	`, cust.ID, in.Label, in.OdSph, in.OdCyl, in.OdAxis, in.OdAdd, in.OsSph, in.OsCyl, in.OsAxis, in.OsAdd, in.PD, in.Notes, in.IsDefault).Scan(
		&rx.ID, &rx.Label,
		&rx.OdSph, &rx.OdCyl, &rx.OdAxis, &rx.OdAdd,
		&rx.OsSph, &rx.OsCyl, &rx.OsAxis, &rx.OsAdd,
		&rx.PD, &rx.Notes, &rx.IsDefault, &rx.CreatedAt, &rx.UpdatedAt,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not save prescription")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, http.StatusInternalServerError, "could not save prescription")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{"prescription": rx})
}

func (s *Service) UpdatePrescription(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	rxID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid prescription id")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 8192)
	var in prescriptionInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := normalizePrescriptionInput(&in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	tx, err := s.pool.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	defer tx.Rollback(r.Context())

	if in.IsDefault {
		if _, err := tx.Exec(r.Context(), `UPDATE customer_prescriptions SET is_default = false WHERE customer_id = $1`, cust.ID); err != nil {
			writeError(w, http.StatusInternalServerError, "internal error")
			return
		}
	}

	var rx PrescriptionDTO
	err = tx.QueryRow(r.Context(), `
		UPDATE customer_prescriptions SET
			label = $3, od_sph = $4, od_cyl = $5, od_axis = $6, od_add = $7,
			os_sph = $8, os_cyl = $9, os_axis = $10, os_add = $11,
			pd = $12, notes = $13, is_default = $14, updated_at = now()
		WHERE id = $1 AND customer_id = $2
		RETURNING id, label, od_sph, od_cyl, od_axis, od_add, os_sph, os_cyl, os_axis, os_add, pd, notes, is_default, created_at, updated_at
	`, rxID, cust.ID, in.Label, in.OdSph, in.OdCyl, in.OdAxis, in.OdAdd, in.OsSph, in.OsCyl, in.OsAxis, in.OsAdd, in.PD, in.Notes, in.IsDefault).Scan(
		&rx.ID, &rx.Label,
		&rx.OdSph, &rx.OdCyl, &rx.OdAxis, &rx.OdAdd,
		&rx.OsSph, &rx.OsCyl, &rx.OsAxis, &rx.OsAdd,
		&rx.PD, &rx.Notes, &rx.IsDefault, &rx.CreatedAt, &rx.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "prescription not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not update prescription")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, http.StatusInternalServerError, "could not update prescription")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"prescription": rx})
}

func (s *Service) DeletePrescription(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	rxID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid prescription id")
		return
	}

	tag, err := s.pool.Exec(r.Context(), `DELETE FROM customer_prescriptions WHERE id = $1 AND customer_id = $2`, rxID, cust.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not delete prescription")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "prescription not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// --- Orders ---

var validOrderStatuses = map[string]bool{
	"pending":   true,
	"confirmed": true,
	"in_lab":    true,
	"ready":     true,
	"delivered": true,
	"cancelled": true,
}

var validPaymentMethods = map[string]bool{
	"cod":              true,
	"bank_transfer":    true,
	"pay_at_shop":      true,
	"whatsapp_confirm": true,
}

var validPaymentStatuses = map[string]bool{
	"cod":              true,
	"pending":          true,
	"receipt_uploaded": true,
	"verified":         true,
}

type OrderItemDTO struct {
	ID            uuid.UUID  `json:"id"`
	ProductID     *uuid.UUID `json:"productId,omitempty"`
	ProductSlug   string     `json:"productSlug"`
	ProductName   string     `json:"productName"`
	ProductBrand  string     `json:"productBrand"`
	ProductImage  string     `json:"productImage"`
	LensPackage   string     `json:"lensPackage"`
	FramePricePKR int        `json:"framePricePkr"`
	LensPricePKR  int        `json:"lensPricePkr"`
	UnitPricePKR  int        `json:"unitPricePkr"`
	Quantity      int        `json:"quantity"`
}

type OrderDTO struct {
	ID                   uuid.UUID       `json:"id"`
	OrderNumber          string          `json:"orderNumber"`
	CustomerID           *uuid.UUID      `json:"customerId,omitempty"`
	Status               string          `json:"status"`
	PaymentMethod        string          `json:"paymentMethod"`
	PaymentStatus        string          `json:"paymentStatus"`
	CustomerName         string          `json:"customerName"`
	CustomerPhone        string          `json:"customerPhone"`
	CustomerEmail        string          `json:"customerEmail"`
	ShippingAddress      string          `json:"shippingAddress"`
	ShippingCity         string          `json:"shippingCity"`
	PrescriptionID       *uuid.UUID      `json:"prescriptionId,omitempty"`
	PrescriptionSnapshot json.RawMessage `json:"prescriptionSnapshot"`
	RxImageURL           string          `json:"rxImageUrl,omitempty"`
	PaymentReceiptURL    string          `json:"paymentReceiptUrl,omitempty"`
	HasRxImage           bool            `json:"hasRxImage"`
	HasPaymentReceipt    bool            `json:"hasPaymentReceipt"`
	Notes                string          `json:"notes"`
	AdminNotes           string          `json:"adminNotes"`
	SubtotalPKR          int             `json:"subtotalPkr"`
	TotalPKR             int             `json:"totalPkr"`
	Items                []OrderItemDTO  `json:"items"`
	CreatedAt            time.Time       `json:"createdAt"`
	UpdatedAt            time.Time       `json:"updatedAt"`
}

type TrackedOrderDTO struct {
	OrderNumber       string         `json:"orderNumber"`
	Status            string         `json:"status"`
	PaymentMethod     string         `json:"paymentMethod"`
	PaymentStatus     string         `json:"paymentStatus"`
	CustomerName      string         `json:"customerName"`
	ShippingCity      string         `json:"shippingCity"`
	HasRxImage        bool           `json:"hasRxImage"`
	HasPaymentReceipt bool           `json:"hasPaymentReceipt"`
	HasPrescription   bool           `json:"hasPrescription"`
	AdminNotes        string         `json:"adminNotes"`
	SubtotalPKR       int            `json:"subtotalPkr"`
	TotalPKR          int            `json:"totalPkr"`
	Items             []OrderItemDTO `json:"items"`
	CreatedAt         time.Time      `json:"createdAt"`
	UpdatedAt         time.Time      `json:"updatedAt"`
}

type manualPrescriptionInput struct {
	Label  string `json:"label"`
	OdSph  string `json:"odSph"`
	OdCyl  string `json:"odCyl"`
	OdAxis string `json:"odAxis"`
	OdAdd  string `json:"odAdd"`
	OsSph  string `json:"osSph"`
	OsCyl  string `json:"osCyl"`
	OsAxis string `json:"osAxis"`
	OsAdd  string `json:"osAdd"`
	PD     string `json:"pd"`
	Notes  string `json:"notes"`
}

type createOrderRequest struct {
	CustomerName       string                   `json:"customerName"`
	CustomerPhone      string                   `json:"customerPhone"`
	CustomerEmail      string                   `json:"customerEmail"`
	ShippingAddress    string                   `json:"shippingAddress"`
	ShippingCity       string                   `json:"shippingCity"`
	PaymentMethod      string                   `json:"paymentMethod"`
	PrescriptionID     string                   `json:"prescriptionId"`
	ManualPrescription *manualPrescriptionInput `json:"manualPrescription"`
	Notes              string                   `json:"notes"`
	Items              []struct {
		ProductID   string `json:"productId"`
		LensPackage string `json:"lensPackage"`
		Quantity    int    `json:"quantity"`
	} `json:"items"`
}

var nonDigitPhoneRe = regexp.MustCompile(`\D+`)

func normalizeTrackingPhone(raw string) string {
	digits := nonDigitPhoneRe.ReplaceAllString(strings.TrimSpace(raw), "")
	if digits == "" {
		return ""
	}
	if strings.HasPrefix(digits, "0092") && len(digits) == 14 {
		return digits[2:]
	}
	if strings.HasPrefix(digits, "03") && len(digits) == 11 {
		return "92" + digits[1:]
	}
	if strings.HasPrefix(digits, "3") && len(digits) == 10 {
		return "92" + digits
	}
	return digits
}

func validateManualPrescription(in *manualPrescriptionInput) ([]byte, bool, error) {
	if in == nil {
		return []byte(`{}`), false, nil
	}
	rx := manualPrescriptionInput{
		Label:  strings.TrimSpace(in.Label),
		OdSph:  strings.TrimSpace(in.OdSph),
		OdCyl:  strings.TrimSpace(in.OdCyl),
		OdAxis: strings.TrimSpace(in.OdAxis),
		OdAdd:  strings.TrimSpace(in.OdAdd),
		OsSph:  strings.TrimSpace(in.OsSph),
		OsCyl:  strings.TrimSpace(in.OsCyl),
		OsAxis: strings.TrimSpace(in.OsAxis),
		OsAdd:  strings.TrimSpace(in.OsAdd),
		PD:     strings.TrimSpace(in.PD),
		Notes:  strings.TrimSpace(in.Notes),
	}
	hasAny := rx.OdSph != "" || rx.OdCyl != "" || rx.OdAxis != "" || rx.OdAdd != "" ||
		rx.OsSph != "" || rx.OsCyl != "" || rx.OsAxis != "" || rx.OsAdd != "" ||
		rx.PD != "" || rx.Notes != ""
	if !hasAny {
		return []byte(`{}`), false, nil
	}
	for _, val := range []string{rx.OdSph, rx.OdCyl, rx.OdAxis, rx.OdAdd, rx.OsSph, rx.OsCyl, rx.OsAxis, rx.OsAdd, rx.PD} {
		if len(val) > 20 {
			return nil, false, errors.New("prescription values must be 20 characters or fewer")
		}
	}
	if len(rx.Label) > 80 {
		return nil, false, errors.New("prescription label must be 80 characters or fewer")
	}
	if len(rx.Notes) > 600 {
		return nil, false, errors.New("prescription notes must be 600 characters or fewer")
	}
	if rx.Label == "" {
		rx.Label = "Manual Prescription"
	}
	data, err := json.Marshal(rx)
	if err != nil {
		return nil, false, err
	}
	return data, true, nil
}

func validateCreateOrderRequest(req *createOrderRequest, isLoggedIn bool) (name, phone, email, addr, city, payment string, err error) {
	if len(req.Items) == 0 || len(req.Items) > 20 {
		return "", "", "", "", "", "", errors.New("order must contain between 1 and 20 items")
	}
	name = strings.TrimSpace(req.CustomerName)
	phone = strings.TrimSpace(req.CustomerPhone)
	addr = strings.TrimSpace(req.ShippingAddress)
	city = strings.TrimSpace(req.ShippingCity)
	if city == "" {
		city = "Karachi"
	}
	payment = strings.TrimSpace(req.PaymentMethod)
	if payment == "" {
		payment = "cod"
	}
	if !validPaymentMethods[payment] {
		return "", "", "", "", "", "", errors.New("invalid payment method")
	}
	if name == "" || phone == "" {
		return "", "", "", "", "", "", errors.New("name and phone number are required")
	}
	if len(normalizeTrackingPhone(phone)) < 10 {
		return "", "", "", "", "", "", errors.New("please enter a valid phone number (at least 10 digits)")
	}
	if (payment == "cod" || payment == "bank_transfer") && addr == "" {
		return "", "", "", "", "", "", errors.New("shipping address is required for delivery orders")
	}
	if !isLoggedIn && strings.TrimSpace(req.PrescriptionID) != "" {
		return "", "", "", "", "", "", errors.New("sign in to use a saved prescription from your Rx Vault")
	}
	emailRaw := strings.TrimSpace(req.CustomerEmail)
	if emailRaw != "" {
		norm, ok := normalizeEmail(emailRaw)
		if !ok {
			return "", "", "", "", "", "", errors.New("please enter a valid email address or leave it blank")
		}
		email = norm
	}
	if len(name) > 120 || len(phone) > 40 || len(addr) > 400 || len(city) > 80 || len(req.Notes) > 1000 {
		return "", "", "", "", "", "", errors.New("one or more fields exceed maximum length")
	}
	return name, phone, email, addr, city, payment, nil
}

func orderFileURLs(orderID uuid.UUID, fileScope string, hasRx, hasReceipt bool) (rxURL, receiptURL string) {
	if fileScope == "admin" {
		if hasRx {
			rxURL = fmt.Sprintf("/api/admin/orders/%s/files/rx", orderID.String())
		}
		if hasReceipt {
			receiptURL = fmt.Sprintf("/api/admin/orders/%s/files/receipt", orderID.String())
		}
	} else if fileScope == "customer" {
		if hasRx {
			rxURL = fmt.Sprintf("/api/customer/orders/%s/files/rx", orderID.String())
		}
		if hasReceipt {
			receiptURL = fmt.Sprintf("/api/customer/orders/%s/files/receipt", orderID.String())
		}
	}
	return rxURL, receiptURL
}

func generateOrderNumber(now time.Time) string {
	b := make([]byte, 3)
	_, _ = rand.Read(b)
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	code := make([]byte, 4)
	for i := range code {
		idx := int(b[i%len(b)]^byte(i*17)) % len(alphabet)
		code[i] = alphabet[idx]
	}
	return fmt.Sprintf("MFE-%s-%s", now.UTC().Format("20060102"), string(code))
}

func (s *Service) fetchOrders(ctx context.Context, fileScope string, whereSQL string, args ...any) ([]OrderDTO, error) {
	query := fmt.Sprintf(`
		SELECT id, order_number, customer_id, status, payment_method, payment_status,
		       customer_name, customer_phone, customer_email,
		       shipping_address, shipping_city,
		       prescription_id, prescription_snapshot, rx_image_path, payment_receipt_url,
		       notes, admin_notes, subtotal_pkr, total_pkr, created_at, updated_at
		FROM orders
		%s
		ORDER BY created_at DESC
		LIMIT 100
	`, whereSQL)

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	orders := make([]OrderDTO, 0)
	orderIDs := make([]uuid.UUID, 0)
	idxByID := make(map[uuid.UUID]int)

	for rows.Next() {
		var o OrderDTO
		var snap []byte
		var rxPath, receiptPath string
		if err := rows.Scan(
			&o.ID, &o.OrderNumber, &o.CustomerID, &o.Status, &o.PaymentMethod, &o.PaymentStatus,
			&o.CustomerName, &o.CustomerPhone, &o.CustomerEmail,
			&o.ShippingAddress, &o.ShippingCity,
			&o.PrescriptionID, &snap, &rxPath, &receiptPath,
			&o.Notes, &o.AdminNotes, &o.SubtotalPKR, &o.TotalPKR, &o.CreatedAt, &o.UpdatedAt,
		); err != nil {
			return nil, err
		}
		if len(snap) == 0 {
			o.PrescriptionSnapshot = json.RawMessage(`{}`)
		} else {
			o.PrescriptionSnapshot = json.RawMessage(snap)
		}
		o.HasRxImage = rxPath != ""
		o.HasPaymentReceipt = receiptPath != ""
		o.RxImageURL, o.PaymentReceiptURL = orderFileURLs(o.ID, fileScope, o.HasRxImage, o.HasPaymentReceipt)
		o.Items = make([]OrderItemDTO, 0)
		idxByID[o.ID] = len(orders)
		orderIDs = append(orderIDs, o.ID)
		orders = append(orders, o)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(orderIDs) == 0 {
		return orders, nil
	}

	itemRows, err := s.pool.Query(ctx, `
		SELECT id, order_id, product_id, product_slug, product_name, product_brand, product_image,
		       lens_package, frame_price_pkr, lens_price_pkr, unit_price_pkr, quantity
		FROM order_items
		WHERE order_id = ANY($1::uuid[])
		ORDER BY id ASC
	`, orderIDs)
	if err != nil {
		return nil, err
	}
	defer itemRows.Close()

	for itemRows.Next() {
		var it OrderItemDTO
		var oid uuid.UUID
		if err := itemRows.Scan(
			&it.ID, &oid, &it.ProductID, &it.ProductSlug, &it.ProductName, &it.ProductBrand, &it.ProductImage,
			&it.LensPackage, &it.FramePricePKR, &it.LensPricePKR, &it.UnitPricePKR, &it.Quantity,
		); err != nil {
			return nil, err
		}
		if pos, ok := idxByID[oid]; ok {
			orders[pos].Items = append(orders[pos].Items, it)
		}
	}
	return orders, itemRows.Err()
}

func (s *Service) ListOrders(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	orders, err := s.fetchOrders(r.Context(), "customer", `WHERE customer_id = $1`, cust.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load orders")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"orders": orders})
}

var (
	lensHintIncludedRe = regexp.MustCompile(`(?i)\b(included|free)\b`)
	lensHintDigitsRe   = regexp.MustCompile(`(\d+)`)
	karachiTZ          = time.FixedZone("PKT", 5*3600)
)

type resolvedLens struct {
	Title    string
	PricePKR int
}

func parseLensHintPrice(priceHint string) int {
	normalized := strings.TrimSpace(priceHint)
	if normalized == "" || lensHintIncludedRe.MatchString(normalized) {
		return 0
	}
	noCommas := strings.ReplaceAll(normalized, ",", "")
	m := lensHintDigitsRe.FindStringSubmatch(noCommas)
	if len(m) < 2 {
		return 0
	}
	parsed, err := strconv.Atoi(m[1])
	if err != nil || parsed < 0 {
		return 0
	}
	return parsed
}

func (s *Service) loadLensCatalog(ctx context.Context) (map[string]resolvedLens, error) {
	catalog := map[string]resolvedLens{
		"frame only (demo lenses)": {
			Title:    "Frame Only (Demo Lenses)",
			PricePKR: 0,
		},
	}

	var rawJSON []byte
	err := s.pool.QueryRow(ctx, `SELECT lens_options_json FROM site_settings WHERE id = 1`).Scan(&rawJSON)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}

	var opts []settings.LensOption
	if len(rawJSON) > 0 {
		_ = json.Unmarshal(rawJSON, &opts)
	}
	if len(opts) == 0 {
		opts = settings.DefaultLensOptions()
	}

	for _, opt := range opts {
		title := strings.TrimSpace(opt.Title)
		if title == "" {
			continue
		}
		catalog[strings.ToLower(title)] = resolvedLens{
			Title:    title,
			PricePKR: parseLensHintPrice(opt.PriceHint),
		}
	}
	return catalog, nil
}

func isPastKarachiDate(dateStr string, now time.Time) bool {
	todayPKT := now.In(karachiTZ).Format("2006-01-02")
	return dateStr < todayPKT
}

func processUploadedOrderImage(fh *multipart.FileHeader, label string) ([]byte, error) {
	if fh.Size > images.MaxFileSize {
		return nil, fmt.Errorf("%s exceeds 5MB limit", label)
	}
	f, err := fh.Open()
	if err != nil {
		return nil, fmt.Errorf("could not read %s", label)
	}
	defer f.Close()
	raw, err := io.ReadAll(io.LimitReader(f, images.MaxFileSize+1))
	if err != nil {
		return nil, fmt.Errorf("could not read %s", label)
	}
	if int64(len(raw)) > images.MaxFileSize {
		return nil, fmt.Errorf("%s exceeds 5MB limit", label)
	}
	processed, err := images.Process(raw)
	if err != nil {
		return nil, fmt.Errorf("%s: %s", label, err.Error())
	}
	return processed.Full, nil
}

func (s *Service) privateOrderDir(orderID uuid.UUID) string {
	return filepath.Join(filepath.Clean(s.cfg.UploadDir), "_private", "orders", orderID.String())
}

func (s *Service) savePrivateOrderImage(orderID uuid.UUID, prefix string, data []byte) (string, error) {
	if s.cfg.UploadDir == "" {
		return "", errors.New("file uploads are not configured")
	}
	dir := s.privateOrderDir(orderID)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	filename := fmt.Sprintf("%s_%s.webp", prefix, uuid.New().String())
	fullPath := filepath.Join(dir, filename)
	if err := os.WriteFile(fullPath, data, 0o600); err != nil {
		return "", err
	}
	return filename, nil
}

func (s *Service) servePrivateOrderFile(w http.ResponseWriter, r *http.Request, orderID uuid.UUID, kind, filename string) {
	if s.cfg.UploadDir == "" || filename == "" {
		writeError(w, http.StatusNotFound, "file not found")
		return
	}
	if kind != "rx" && kind != "receipt" {
		writeError(w, http.StatusBadRequest, "invalid file kind")
		return
	}
	baseName := filepath.Base(filename)
	if baseName == "." || baseName == ".." || baseName != filename {
		writeError(w, http.StatusNotFound, "file not found")
		return
	}
	dir := s.privateOrderDir(orderID)
	fullPath := filepath.Join(dir, baseName)
	if !strings.HasPrefix(filepath.Clean(fullPath), filepath.Clean(dir)+string(os.PathSeparator)) {
		writeError(w, http.StatusNotFound, "file not found")
		return
	}
	if _, err := os.Stat(fullPath); err != nil {
		writeError(w, http.StatusNotFound, "file not found")
		return
	}
	w.Header().Set("Content-Type", "image/webp")
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeFile(w, r, fullPath)
}

func (s *Service) CreateOrder(w http.ResponseWriter, r *http.Request) {
	_, ordering, _ := s.featureFlags(r.Context())
	if !ordering {
		writeError(w, http.StatusForbidden, "online ordering is currently disabled — please order via WhatsApp")
		return
	}
	if !s.orderLimiter.Allow(s.clientIP(r)) {
		w.Header().Set("Retry-After", "900")
		writeError(w, http.StatusTooManyRequests, "too many orders placed recently, please try again shortly")
		return
	}

	cust, isLoggedIn := customerFromContext(r.Context())

	var req createOrderRequest
	var rxImageBytes []byte
	var receiptImageBytes []byte

	ct := strings.ToLower(r.Header.Get("Content-Type"))
	if strings.HasPrefix(ct, "multipart/form-data") {
		r.Body = http.MaxBytesReader(w, r.Body, 12<<20)
		if err := r.ParseMultipartForm(12 << 20); err != nil {
			var maxErr *http.MaxBytesError
			if errors.As(err, &maxErr) {
				writeError(w, http.StatusRequestEntityTooLarge, "upload payload exceeds 12MB maximum")
				return
			}
			writeError(w, http.StatusBadRequest, "invalid multipart form")
			return
		}
		defer func() {
			if r.MultipartForm != nil {
				_ = r.MultipartForm.RemoveAll()
			}
		}()

		payloadStr := strings.TrimSpace(r.FormValue("payload"))
		if payloadStr == "" {
			writeError(w, http.StatusBadRequest, "missing order payload")
			return
		}
		if err := json.Unmarshal([]byte(payloadStr), &req); err != nil {
			writeError(w, http.StatusBadRequest, "invalid order payload")
			return
		}
		if fhs := r.MultipartForm.File["rxImage"]; len(fhs) > 0 {
			data, err := processUploadedOrderImage(fhs[0], "prescription photo")
			if err != nil {
				writeError(w, http.StatusBadRequest, err.Error())
				return
			}
			rxImageBytes = data
		}
		if fhs := r.MultipartForm.File["paymentReceipt"]; len(fhs) > 0 {
			data, err := processUploadedOrderImage(fhs[0], "payment receipt")
			if err != nil {
				writeError(w, http.StatusBadRequest, err.Error())
				return
			}
			receiptImageBytes = data
		}
	} else {
		r.Body = http.MaxBytesReader(w, r.Body, 32768)
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeError(w, http.StatusBadRequest, "invalid request body")
			return
		}
	}

	name, phone, email, addr, city, payment, err := validateCreateOrderRequest(&req, isLoggedIn)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if isLoggedIn && email == "" {
		email = cust.Email
	}

	var customerID *uuid.UUID
	if isLoggedIn {
		cid := cust.ID
		customerID = &cid
	}

	var rxUUID *uuid.UUID
	rxSnapshot := []byte(`{}`)
	if isLoggedIn && strings.TrimSpace(req.PrescriptionID) != "" {
		parsedRx, err := uuid.Parse(strings.TrimSpace(req.PrescriptionID))
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid prescription id")
			return
		}
		var rx PrescriptionDTO
		err = s.pool.QueryRow(r.Context(), `
			SELECT id, label, od_sph, od_cyl, od_axis, od_add, os_sph, os_cyl, os_axis, os_add, pd, notes, is_default, created_at, updated_at
			FROM customer_prescriptions
			WHERE id = $1 AND customer_id = $2
		`, parsedRx, cust.ID).Scan(
			&rx.ID, &rx.Label,
			&rx.OdSph, &rx.OdCyl, &rx.OdAxis, &rx.OdAdd,
			&rx.OsSph, &rx.OsCyl, &rx.OsAxis, &rx.OsAdd,
			&rx.PD, &rx.Notes, &rx.IsDefault, &rx.CreatedAt, &rx.UpdatedAt,
		)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				writeError(w, http.StatusBadRequest, "selected prescription was not found")
				return
			}
			writeError(w, http.StatusInternalServerError, "could not load prescription")
			return
		}
		rxUUID = &rx.ID
		rxSnapshot, _ = json.Marshal(rx)
	} else if req.ManualPrescription != nil {
		snapBytes, _, err := validateManualPrescription(req.ManualPrescription)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		rxSnapshot = snapBytes
	}

	paymentStatus := "pending"
	if payment == "cod" {
		paymentStatus = "cod"
	} else if len(receiptImageBytes) > 0 {
		paymentStatus = "receipt_uploaded"
	}

	lensCatalog, err := s.loadLensCatalog(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load lens pricing")
		return
	}

	type parsedOrderItem struct {
		productID       uuid.UUID
		resolvedLensOpt resolvedLens
		quantity        int
	}
	parsedItems := make([]parsedOrderItem, 0, len(req.Items))
	qtyByProduct := make(map[uuid.UUID]int, len(req.Items))
	for _, rawItem := range req.Items {
		pid, err := uuid.Parse(strings.TrimSpace(rawItem.ProductID))
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid product id in cart")
			return
		}
		if rawItem.Quantity < 1 || rawItem.Quantity > 20 {
			writeError(w, http.StatusBadRequest, "item quantity must be between 1 and 20")
			return
		}
		lensPkg := strings.TrimSpace(rawItem.LensPackage)
		if lensPkg == "" {
			lensPkg = "Frame Only (Demo Lenses)"
		}
		resolvedLensOpt, lensOK := lensCatalog[strings.ToLower(lensPkg)]
		if !lensOK {
			writeError(w, http.StatusBadRequest, "unknown lens package selected")
			return
		}
		parsedItems = append(parsedItems, parsedOrderItem{
			productID:       pid,
			resolvedLensOpt: resolvedLensOpt,
			quantity:        rawItem.Quantity,
		})
		qtyByProduct[pid] += rawItem.Quantity
	}

	productIDs := make([]uuid.UUID, 0, len(qtyByProduct))
	for pid := range qtyByProduct {
		productIDs = append(productIDs, pid)
	}
	sort.Slice(productIDs, func(i, j int) bool {
		return productIDs[i].String() < productIDs[j].String()
	})

	tx, err := s.pool.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	defer tx.Rollback(r.Context())

	type lockedProduct struct {
		slug          string
		name          string
		brand         string
		image         string
		price         *int32
		inStock       bool
		stockQuantity *int32
	}
	productsByID := make(map[uuid.UUID]lockedProduct, len(productIDs))

	for _, pid := range productIDs {
		var lp lockedProduct
		err = tx.QueryRow(r.Context(), `
			SELECT p.slug, p.name, p.brand, p.price, p.in_stock, p.stock_quantity,
			       COALESCE((SELECT pi.path FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position ASC LIMIT 1), '')
			FROM products p
			WHERE p.id = $1
			FOR UPDATE
		`, pid).Scan(&lp.slug, &lp.name, &lp.brand, &lp.price, &lp.inStock, &lp.stockQuantity, &lp.image)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				writeError(w, http.StatusBadRequest, "a product in your bag is no longer available")
				return
			}
			writeError(w, http.StatusInternalServerError, "could not verify product")
			return
		}
		if !lp.inStock {
			writeError(w, http.StatusBadRequest, fmt.Sprintf("%s is currently out of stock", lp.name))
			return
		}
		needQty := qtyByProduct[pid]
		if lp.stockQuantity != nil {
			if *lp.stockQuantity <= 0 {
				writeError(w, http.StatusBadRequest, fmt.Sprintf("%s is currently out of stock", lp.name))
				return
			}
			if int(*lp.stockQuantity) < needQty {
				writeError(w, http.StatusBadRequest, fmt.Sprintf("Only %d left in stock for %s", *lp.stockQuantity, lp.name))
				return
			}
			if _, err := tx.Exec(r.Context(), `
				UPDATE products
				SET stock_quantity = stock_quantity - $1,
				    in_stock = CASE WHEN stock_quantity - $1 <= 0 THEN FALSE ELSE in_stock END,
				    updated_at = now()
				WHERE id = $2
			`, needQty, pid); err != nil {
				writeError(w, http.StatusInternalServerError, "could not update product stock")
				return
			}
		}
		productsByID[pid] = lp
	}

	resolvedItems := make([]OrderItemDTO, 0, len(parsedItems))
	subtotal := 0

	for _, item := range parsedItems {
		lp := productsByID[item.productID]
		framePrice := 0
		if lp.price != nil && *lp.price > 0 {
			framePrice = int(*lp.price)
		}
		unitPrice := framePrice + item.resolvedLensOpt.PricePKR
		subtotal += unitPrice * item.quantity

		pidCopy := item.productID
		resolvedItems = append(resolvedItems, OrderItemDTO{
			ProductID:     &pidCopy,
			ProductSlug:   lp.slug,
			ProductName:   lp.name,
			ProductBrand:  lp.brand,
			ProductImage:  lp.image,
			LensPackage:   item.resolvedLensOpt.Title,
			FramePricePKR: framePrice,
			LensPricePKR:  item.resolvedLensOpt.PricePKR,
			UnitPricePKR:  unitPrice,
			Quantity:      item.quantity,
		})
	}

	var order OrderDTO
	var snap []byte
	inserted := false
	for attempt := 0; attempt < 5; attempt++ {
		orderNumber := generateOrderNumber(time.Now())
		if _, err := tx.Exec(r.Context(), `SAVEPOINT sp_order_insert`); err != nil {
			writeError(w, http.StatusInternalServerError, "could not place order")
			return
		}
		err = tx.QueryRow(r.Context(), `
			INSERT INTO orders (
				order_number, customer_id, status, payment_method, payment_status,
				customer_name, customer_phone, customer_email,
				shipping_address, shipping_city,
				prescription_id, prescription_snapshot, notes,
				subtotal_pkr, total_pkr
			) VALUES ($1,$2,'pending',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)
			RETURNING id, order_number, customer_id, status, payment_method, payment_status,
			          customer_name, customer_phone, customer_email,
			          shipping_address, shipping_city,
			          prescription_id, prescription_snapshot, notes, admin_notes,
			          subtotal_pkr, total_pkr, created_at, updated_at
		`, orderNumber, customerID, payment, paymentStatus, name, phone, email, addr, city, rxUUID, rxSnapshot, strings.TrimSpace(req.Notes), subtotal).Scan(
			&order.ID, &order.OrderNumber, &order.CustomerID, &order.Status, &order.PaymentMethod, &order.PaymentStatus,
			&order.CustomerName, &order.CustomerPhone, &order.CustomerEmail,
			&order.ShippingAddress, &order.ShippingCity,
			&order.PrescriptionID, &snap, &order.Notes, &order.AdminNotes,
			&order.SubtotalPKR, &order.TotalPKR, &order.CreatedAt, &order.UpdatedAt,
		)
		if err == nil {
			_, _ = tx.Exec(r.Context(), `RELEASE SAVEPOINT sp_order_insert`)
			inserted = true
			break
		}
		_, _ = tx.Exec(r.Context(), `ROLLBACK TO SAVEPOINT sp_order_insert`)
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			continue
		}
		writeError(w, http.StatusInternalServerError, "could not place order")
		return
	}
	if !inserted {
		writeError(w, http.StatusInternalServerError, "could not generate unique order number")
		return
	}
	order.PrescriptionSnapshot = json.RawMessage(snap)
	order.Items = make([]OrderItemDTO, 0, len(resolvedItems))

	for _, it := range resolvedItems {
		err = tx.QueryRow(r.Context(), `
			INSERT INTO order_items (
				order_id, product_id, product_slug, product_name, product_brand, product_image,
				lens_package, frame_price_pkr, lens_price_pkr, unit_price_pkr, quantity
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
			RETURNING id
		`, order.ID, it.ProductID, it.ProductSlug, it.ProductName, it.ProductBrand, it.ProductImage,
			it.LensPackage, it.FramePricePKR, it.LensPricePKR, it.UnitPricePKR, it.Quantity).Scan(&it.ID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "could not save order items")
			return
		}
		order.Items = append(order.Items, it)
	}

	if len(rxImageBytes) > 0 || len(receiptImageBytes) > 0 {
		var savedFiles []string
		cleanupSaved := func() {
			dir := s.privateOrderDir(order.ID)
			for _, f := range savedFiles {
				_ = os.Remove(filepath.Join(dir, f))
			}
			_ = os.Remove(dir)
		}
		var rxFile, receiptFile string
		if len(rxImageBytes) > 0 {
			f, err := s.savePrivateOrderImage(order.ID, "rx", rxImageBytes)
			if err != nil {
				cleanupSaved()
				writeError(w, http.StatusInternalServerError, "could not save prescription image")
				return
			}
			rxFile = f
			savedFiles = append(savedFiles, f)
		}
		if len(receiptImageBytes) > 0 {
			f, err := s.savePrivateOrderImage(order.ID, "receipt", receiptImageBytes)
			if err != nil {
				cleanupSaved()
				writeError(w, http.StatusInternalServerError, "could not save payment receipt")
				return
			}
			receiptFile = f
			savedFiles = append(savedFiles, f)
		}
		if _, err := tx.Exec(r.Context(), `
			UPDATE orders SET rx_image_path = $2, payment_receipt_url = $3 WHERE id = $1
		`, order.ID, rxFile, receiptFile); err != nil {
			cleanupSaved()
			writeError(w, http.StatusInternalServerError, "could not attach uploaded files")
			return
		}
		order.HasRxImage = rxFile != ""
		order.HasPaymentReceipt = receiptFile != ""
		if isLoggedIn {
			order.RxImageURL, order.PaymentReceiptURL = orderFileURLs(order.ID, "customer", order.HasRxImage, order.HasPaymentReceipt)
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		if len(rxImageBytes) > 0 || len(receiptImageBytes) > 0 {
			_ = os.RemoveAll(s.privateOrderDir(order.ID))
		}
		writeError(w, http.StatusInternalServerError, "could not place order")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{"order": order})
}

func (s *Service) TrackOrder(w http.ResponseWriter, r *http.Request) {
	if !s.trackLimiter.Allow(s.clientIP(r)) {
		w.Header().Set("Retry-After", "900")
		writeError(w, http.StatusTooManyRequests, "too many tracking attempts, please try again shortly")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var req struct {
		OrderNumber string `json:"orderNumber"`
		Phone       string `json:"phone"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	orderNumber := strings.ToUpper(strings.TrimSpace(req.OrderNumber))
	phoneNorm := normalizeTrackingPhone(req.Phone)
	if orderNumber == "" || phoneNorm == "" {
		writeError(w, http.StatusBadRequest, "order number and phone number are required")
		return
	}
	if s.pool == nil {
		writeError(w, http.StatusNotFound, "Order not found. Please check your Order Number and Phone Number.")
		return
	}

	var orderID uuid.UUID
	var storedPhone, rxPath, receiptPath string
	var snap []byte
	var dto TrackedOrderDTO
	err := s.pool.QueryRow(r.Context(), `
		SELECT id, order_number, status, payment_method, payment_status,
		       customer_name, customer_phone, shipping_city,
		       prescription_snapshot, rx_image_path, payment_receipt_url,
		       admin_notes, subtotal_pkr, total_pkr, created_at, updated_at
		FROM orders
		WHERE UPPER(order_number) = $1
		LIMIT 1
	`, orderNumber).Scan(
		&orderID, &dto.OrderNumber, &dto.Status, &dto.PaymentMethod, &dto.PaymentStatus,
		&dto.CustomerName, &storedPhone, &dto.ShippingCity,
		&snap, &rxPath, &receiptPath,
		&dto.AdminNotes, &dto.SubtotalPKR, &dto.TotalPKR, &dto.CreatedAt, &dto.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "Order not found. Please check your Order Number and Phone Number.")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not look up order")
		return
	}
	if normalizeTrackingPhone(storedPhone) != phoneNorm {
		writeError(w, http.StatusNotFound, "Order not found. Please check your Order Number and Phone Number.")
		return
	}

	dto.HasRxImage = rxPath != ""
	dto.HasPaymentReceipt = receiptPath != ""
	trimmedSnap := strings.TrimSpace(string(snap))
	dto.HasPrescription = trimmedSnap != "" && trimmedSnap != "{}" && trimmedSnap != "null"

	itemRows, err := s.pool.Query(r.Context(), `
		SELECT id, product_id, product_slug, product_name, product_brand, product_image,
		       lens_package, frame_price_pkr, lens_price_pkr, unit_price_pkr, quantity
		FROM order_items
		WHERE order_id = $1
		ORDER BY id ASC
	`, orderID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load order items")
		return
	}
	defer itemRows.Close()

	dto.Items = make([]OrderItemDTO, 0)
	for itemRows.Next() {
		var it OrderItemDTO
		if err := itemRows.Scan(
			&it.ID, &it.ProductID, &it.ProductSlug, &it.ProductName, &it.ProductBrand, &it.ProductImage,
			&it.LensPackage, &it.FramePricePKR, &it.LensPricePKR, &it.UnitPricePKR, &it.Quantity,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "could not read order items")
			return
		}
		dto.Items = append(dto.Items, it)
	}
	writeJSON(w, http.StatusOK, map[string]any{"order": dto})
}

func (s *Service) CustomerGetOrderFile(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	orderID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid order id")
		return
	}
	kind := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "kind")))
	if kind != "rx" && kind != "receipt" {
		writeError(w, http.StatusBadRequest, "invalid file kind")
		return
	}
	col := "rx_image_path"
	if kind == "receipt" {
		col = "payment_receipt_url"
	}
	var filename string
	err = s.pool.QueryRow(r.Context(), fmt.Sprintf(`
		SELECT %s FROM orders WHERE id = $1 AND customer_id = $2
	`, col), orderID, cust.ID).Scan(&filename)
	if err != nil {
		writeError(w, http.StatusNotFound, "file not found")
		return
	}
	s.servePrivateOrderFile(w, r, orderID, kind, filename)
}

func (s *Service) AdminGetOrderFile(w http.ResponseWriter, r *http.Request) {
	orderID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid order id")
		return
	}
	kind := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "kind")))
	if kind != "rx" && kind != "receipt" {
		writeError(w, http.StatusBadRequest, "invalid file kind")
		return
	}
	col := "rx_image_path"
	if kind == "receipt" {
		col = "payment_receipt_url"
	}
	var filename string
	err = s.pool.QueryRow(r.Context(), fmt.Sprintf(`
		SELECT %s FROM orders WHERE id = $1
	`, col), orderID).Scan(&filename)
	if err != nil {
		writeError(w, http.StatusNotFound, "file not found")
		return
	}
	s.servePrivateOrderFile(w, r, orderID, kind, filename)
}

func restoreOrderStock(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) error {
	_, err := tx.Exec(ctx, `
		UPDATE products p
		SET stock_quantity = p.stock_quantity + oi.qty,
		    in_stock = CASE WHEN p.stock_quantity = 0 AND oi.qty > 0 THEN TRUE ELSE p.in_stock END,
		    updated_at = now()
		FROM (
			SELECT product_id, SUM(quantity)::int AS qty
			FROM order_items
			WHERE order_id = $1 AND product_id IS NOT NULL
			GROUP BY product_id
		) oi
		WHERE p.id = oi.product_id
		  AND p.stock_quantity IS NOT NULL
	`, orderID)
	return err
}

func (s *Service) CancelOrder(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	orderID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid order id")
		return
	}

	tx, err := s.pool.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	defer tx.Rollback(r.Context())

	var currentStatus string
	err = tx.QueryRow(r.Context(), `
		SELECT status FROM orders WHERE id = $1 AND customer_id = $2 FOR UPDATE
	`, orderID, cust.ID).Scan(&currentStatus)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "order not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	if currentStatus != "pending" {
		writeError(w, http.StatusBadRequest, "only pending orders can be cancelled online; contact us on WhatsApp for changes")
		return
	}

	if _, err := tx.Exec(r.Context(), `
		UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1 AND customer_id = $2
	`, orderID, cust.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not cancel order")
		return
	}
	if err := restoreOrderStock(r.Context(), tx, orderID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not restore product stock")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, http.StatusInternalServerError, "could not cancel order")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "cancelled"})
}

// --- Appointments ---

var validServiceTypes = map[string]bool{
	"eye_test":          true,
	"frame_fitting":     true,
	"lens_consultation": true,
	"frame_adjustment":  true,
}

var validAppointmentStatuses = map[string]bool{
	"pending":   true,
	"confirmed": true,
	"completed": true,
	"cancelled": true,
}

type AppointmentDTO struct {
	ID            uuid.UUID  `json:"id"`
	CustomerID    *uuid.UUID `json:"customerId,omitempty"`
	CustomerName  string     `json:"customerName"`
	CustomerPhone string     `json:"customerPhone"`
	CustomerEmail string     `json:"customerEmail"`
	ServiceType   string     `json:"serviceType"`
	PreferredDate string     `json:"preferredDate"`
	PreferredSlot string     `json:"preferredSlot"`
	Notes         string     `json:"notes"`
	Status        string     `json:"status"`
	AdminNotes    string     `json:"adminNotes"`
	CreatedAt     time.Time  `json:"createdAt"`
	UpdatedAt     time.Time  `json:"updatedAt"`
}

func (s *Service) fetchAppointments(ctx context.Context, whereSQL string, orderSQL string, args ...any) ([]AppointmentDTO, error) {
	query := fmt.Sprintf(`
		SELECT id, customer_id, customer_name, customer_phone, customer_email,
		       service_type, to_char(preferred_date, 'YYYY-MM-DD'), preferred_slot,
		       notes, status, admin_notes, created_at, updated_at
		FROM appointments
		%s
		%s
		LIMIT 100
	`, whereSQL, orderSQL)

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]AppointmentDTO, 0)
	for rows.Next() {
		var a AppointmentDTO
		if err := rows.Scan(
			&a.ID, &a.CustomerID, &a.CustomerName, &a.CustomerPhone, &a.CustomerEmail,
			&a.ServiceType, &a.PreferredDate, &a.PreferredSlot,
			&a.Notes, &a.Status, &a.AdminNotes, &a.CreatedAt, &a.UpdatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, a)
	}
	return list, rows.Err()
}

func (s *Service) ListAppointments(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	list, err := s.fetchAppointments(r.Context(), `WHERE customer_id = $1`, `ORDER BY preferred_date DESC, created_at DESC`, cust.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load appointments")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"appointments": list})
}

func (s *Service) CreateAppointment(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	portal, _, appointments := s.featureFlags(r.Context())
	if !portal || !appointments {
		writeError(w, http.StatusForbidden, "in-store appointment booking is currently disabled — walk-ins are welcome")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 8192)
	var req struct {
		CustomerName  string `json:"customerName"`
		CustomerPhone string `json:"customerPhone"`
		ServiceType   string `json:"serviceType"`
		PreferredDate string `json:"preferredDate"`
		PreferredSlot string `json:"preferredSlot"`
		Notes         string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	name := strings.TrimSpace(req.CustomerName)
	phone := strings.TrimSpace(req.CustomerPhone)
	svcType := strings.TrimSpace(req.ServiceType)
	slot := strings.TrimSpace(req.PreferredSlot)
	notes := strings.TrimSpace(req.Notes)

	if name == "" || phone == "" {
		writeError(w, http.StatusBadRequest, "name and phone number are required")
		return
	}
	if !validServiceTypes[svcType] {
		writeError(w, http.StatusBadRequest, "invalid appointment service type")
		return
	}
	if slot == "" || len(slot) > 40 {
		writeError(w, http.StatusBadRequest, "preferred time slot is required")
		return
	}
	parsedDate, err := time.Parse("2006-01-02", strings.TrimSpace(req.PreferredDate))
	if err != nil {
		writeError(w, http.StatusBadRequest, "preferred date must be YYYY-MM-DD")
		return
	}
	if isPastKarachiDate(parsedDate.Format("2006-01-02"), time.Now()) {
		writeError(w, http.StatusBadRequest, "appointment date cannot be in the past")
		return
	}
	if len(name) > 120 || len(phone) > 40 || len(notes) > 1000 {
		writeError(w, http.StatusBadRequest, "one or more fields exceed maximum length")
		return
	}

	var a AppointmentDTO
	err = s.pool.QueryRow(r.Context(), `
		INSERT INTO appointments (
			customer_id, customer_name, customer_phone, customer_email,
			service_type, preferred_date, preferred_slot, notes, status
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending')
		RETURNING id, customer_id, customer_name, customer_phone, customer_email,
		          service_type, to_char(preferred_date, 'YYYY-MM-DD'), preferred_slot,
		          notes, status, admin_notes, created_at, updated_at
	`, cust.ID, name, phone, cust.Email, svcType, parsedDate.Format("2006-01-02"), slot, notes).Scan(
		&a.ID, &a.CustomerID, &a.CustomerName, &a.CustomerPhone, &a.CustomerEmail,
		&a.ServiceType, &a.PreferredDate, &a.PreferredSlot,
		&a.Notes, &a.Status, &a.AdminNotes, &a.CreatedAt, &a.UpdatedAt,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not book appointment")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{"appointment": a})
}

func (s *Service) CancelAppointment(w http.ResponseWriter, r *http.Request) {
	cust, ok := customerFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	apptID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid appointment id")
		return
	}

	var currentStatus string
	err = s.pool.QueryRow(r.Context(), `
		SELECT status FROM appointments WHERE id = $1 AND customer_id = $2
	`, apptID, cust.ID).Scan(&currentStatus)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "appointment not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	if currentStatus != "pending" && currentStatus != "confirmed" {
		writeError(w, http.StatusBadRequest, "this appointment can no longer be cancelled")
		return
	}

	if _, err := s.pool.Exec(r.Context(), `
		UPDATE appointments SET status = 'cancelled', updated_at = now() WHERE id = $1 AND customer_id = $2
	`, apptID, cust.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not cancel appointment")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "cancelled"})
}

// --- Admin Endpoints ---

func (s *Service) AdminListOrders(w http.ResponseWriter, r *http.Request) {
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	var orders []OrderDTO
	var err error
	if status != "" && status != "all" {
		if !validOrderStatuses[status] {
			writeError(w, http.StatusBadRequest, "invalid status filter")
			return
		}
		orders, err = s.fetchOrders(r.Context(), "admin", `WHERE status = $1`, status)
	} else {
		orders, err = s.fetchOrders(r.Context(), "admin", ``)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load orders")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"orders": orders})
}

func (s *Service) AdminUpdateOrder(w http.ResponseWriter, r *http.Request) {
	orderID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid order id")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var req struct {
		Status        string `json:"status"`
		PaymentStatus string `json:"paymentStatus"`
		AdminNotes    string `json:"adminNotes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	status := strings.TrimSpace(req.Status)
	if !validOrderStatuses[status] {
		writeError(w, http.StatusBadRequest, "invalid order status")
		return
	}
	paymentStatus := strings.TrimSpace(req.PaymentStatus)
	if paymentStatus != "" && !validPaymentStatuses[paymentStatus] {
		writeError(w, http.StatusBadRequest, "invalid payment status")
		return
	}
	adminNotes := strings.TrimSpace(req.AdminNotes)
	if len(adminNotes) > 1000 {
		writeError(w, http.StatusBadRequest, "admin notes must be 1000 characters or fewer")
		return
	}

	tx, err := s.pool.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	defer tx.Rollback(r.Context())

	var prevStatus string
	var prevPayStatus string
	err = tx.QueryRow(r.Context(), `
		SELECT status, payment_status FROM orders WHERE id = $1 FOR UPDATE
	`, orderID).Scan(&prevStatus, &prevPayStatus)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "order not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load order")
		return
	}

	nextPayStatus := prevPayStatus
	if paymentStatus != "" {
		nextPayStatus = paymentStatus
	}

	if _, err := tx.Exec(r.Context(), `
		UPDATE orders SET status = $2, payment_status = $3, admin_notes = $4, updated_at = now()
		WHERE id = $1
	`, orderID, status, nextPayStatus, adminNotes); err != nil {
		writeError(w, http.StatusInternalServerError, "could not update order")
		return
	}
	if prevStatus != "cancelled" && status == "cancelled" {
		if err := restoreOrderStock(r.Context(), tx, orderID); err != nil {
			writeError(w, http.StatusInternalServerError, "could not restore product stock")
			return
		}
	}
	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, http.StatusInternalServerError, "could not update order")
		return
	}

	orders, err := s.fetchOrders(r.Context(), "admin", `WHERE id = $1`, orderID)
	if err != nil || len(orders) == 0 {
		writeJSON(w, http.StatusOK, map[string]string{"status": status})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"order": orders[0]})
}

func (s *Service) AdminListAppointments(w http.ResponseWriter, r *http.Request) {
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	var list []AppointmentDTO
	var err error
	if status != "" && status != "all" {
		if !validAppointmentStatuses[status] {
			writeError(w, http.StatusBadRequest, "invalid status filter")
			return
		}
		list, err = s.fetchAppointments(r.Context(), `WHERE status = $1`, `ORDER BY preferred_date DESC, created_at DESC`, status)
	} else {
		list, err = s.fetchAppointments(r.Context(), ``, `ORDER BY preferred_date DESC, created_at DESC`)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load appointments")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"appointments": list})
}

func (s *Service) AdminUpdateAppointment(w http.ResponseWriter, r *http.Request) {
	apptID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid appointment id")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var req struct {
		Status     string `json:"status"`
		AdminNotes string `json:"adminNotes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	status := strings.TrimSpace(req.Status)
	if !validAppointmentStatuses[status] {
		writeError(w, http.StatusBadRequest, "invalid appointment status")
		return
	}
	adminNotes := strings.TrimSpace(req.AdminNotes)
	if len(adminNotes) > 1000 {
		writeError(w, http.StatusBadRequest, "admin notes must be 1000 characters or fewer")
		return
	}

	var a AppointmentDTO
	err = s.pool.QueryRow(r.Context(), `
		UPDATE appointments SET status = $2, admin_notes = $3, updated_at = now()
		WHERE id = $1
		RETURNING id, customer_id, customer_name, customer_phone, customer_email,
		          service_type, to_char(preferred_date, 'YYYY-MM-DD'), preferred_slot,
		          notes, status, admin_notes, created_at, updated_at
	`, apptID, status, adminNotes).Scan(
		&a.ID, &a.CustomerID, &a.CustomerName, &a.CustomerPhone, &a.CustomerEmail,
		&a.ServiceType, &a.PreferredDate, &a.PreferredSlot,
		&a.Notes, &a.Status, &a.AdminNotes, &a.CreatedAt, &a.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "appointment not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not update appointment")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"appointment": a})
}

type AdminCustomerSummaryDTO struct {
	ID               uuid.UUID `json:"id"`
	Email            string    `json:"email"`
	FullName         string    `json:"fullName"`
	Phone            string    `json:"phone"`
	City             string    `json:"city"`
	CreatedAt        time.Time `json:"createdAt"`
	OrderCount       int       `json:"orderCount"`
	AppointmentCount int       `json:"appointmentCount"`
	WishlistCount    int       `json:"wishlistCount"`
}

func (s *Service) AdminListCustomers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.pool.Query(r.Context(), `
		SELECT
			c.id, c.email, c.full_name, c.phone, c.city, c.created_at,
			(SELECT COUNT(*)::int FROM orders o WHERE o.customer_id = c.id),
			(SELECT COUNT(*)::int FROM appointments a WHERE a.customer_id = c.id),
			(SELECT COUNT(*)::int FROM customer_wishlist w WHERE w.customer_id = c.id)
		FROM customers c
		ORDER BY c.created_at DESC
		LIMIT 200
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load customers")
		return
	}
	defer rows.Close()

	list := make([]AdminCustomerSummaryDTO, 0)
	for rows.Next() {
		var c AdminCustomerSummaryDTO
		if err := rows.Scan(
			&c.ID, &c.Email, &c.FullName, &c.Phone, &c.City, &c.CreatedAt,
			&c.OrderCount, &c.AppointmentCount, &c.WishlistCount,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "could not read customers")
			return
		}
		list = append(list, c)
	}
	writeJSON(w, http.StatusOK, map[string]any{"customers": list})
}
