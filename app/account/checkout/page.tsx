"use client";

import Link from "next/link";
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useState } from "react";
import { useCustomer } from "@/components/CustomerProvider";
import { ProductImage } from "@/components/ProductImage";
import {
  customerFetch,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  type Order,
  type PaymentMethod,
  type Prescription,
} from "@/lib/customer-types";
import { resizeImageToWebP } from "@/lib/client-image";
import { tryBuildWhatsAppLink } from "@/lib/whatsapp";

type RxMode = "photo" | "manual" | "later";

type PaymentConfig = {
  whatsappNumber: string;
  shopName: string;
  bankName: string;
  bankAccountTitle: string;
  bankAccountNumber: string;
  walletProvider: string;
  walletAccountTitle: string;
  walletNumber: string;
  rxAdvanceNote: string;
};

type ManualRxState = {
  odSph: string;
  odCyl: string;
  odAxis: string;
  odAdd: string;
  osSph: string;
  osCyl: string;
  osAxis: string;
  osAdd: string;
  pd: string;
  notes: string;
};

const EMPTY_MANUAL_RX: ManualRxState = {
  odSph: "",
  odCyl: "",
  odAxis: "",
  odAdd: "",
  osSph: "",
  osCyl: "",
  osAxis: "",
  osAdd: "",
  pd: "",
  notes: "",
};

const MAX_RAW_UPLOAD_BYTES = 20 * 1024 * 1024;
const MAX_COMPRESSED_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_UPLOAD_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function validateRawUploadFile(file: File): string | null {
  if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
    return "Please upload a JPG, PNG, or WebP image.";
  }
  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    return "Image must be 20MB or smaller.";
  }
  return null;
}

function formatFileSizeKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function CustomerCheckoutPage() {
  const {
    features,
    customer,
    authLoading,
    cartLoaded,
    cart,
    cartSubtotal,
    clearCart,
    refreshCustomer,
  } = useCustomer();

  const onlineOrderingEnabled = features.showOnlineOrdering;

  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [selectedRxId, setSelectedRxId] = useState<string>("");
  const [rxModeDraft, setRxModeDraft] = useState<RxMode | null>(null);
  const [rxFile, setRxFile] = useState<File | null>(null);
  const [rxPreviewUrl, setRxPreviewUrl] = useState<string | null>(null);
  const [processingRx, setProcessingRx] = useState(false);
  const [manualRx, setManualRx] = useState<ManualRxState>(EMPTY_MANUAL_RX);

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [processingReceipt, setProcessingReceipt] = useState(false);

  const isProcessingImage = processingRx || processingReceipt;
  const rxMode: RxMode =
    rxModeDraft ?? (customer && selectedRxId ? "manual" : "photo");

  const [customerNameDraft, setCustomerNameDraft] = useState<string | null>(null);
  const [customerPhoneDraft, setCustomerPhoneDraft] = useState<string | null>(null);
  const [customerEmailDraft, setCustomerEmailDraft] = useState<string | null>(null);
  const [shippingCityDraft, setShippingCityDraft] = useState<string | null>(null);
  const [shippingAddressDraft, setShippingAddressDraft] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const requiresShippingAddress =
    paymentMethod === "cod" || paymentMethod === "bank_transfer";
  const [notes, setNotes] = useState("");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [payConfig, setPayConfig] = useState<PaymentConfig>({
    whatsappNumber: "",
    shopName: "Mehar for Eyes",
    bankName: "",
    bankAccountTitle: "",
    bankAccountNumber: "",
    walletProvider: "",
    walletAccountTitle: "",
    walletNumber: "",
    rxAdvanceNote: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  const customerName = customerNameDraft ?? customer?.fullName ?? "";
  const customerPhone = customerPhoneDraft ?? customer?.phone ?? "";
  const customerEmail = customerEmailDraft ?? customer?.email ?? "";
  const shippingCity = shippingCityDraft ?? customer?.city ?? "Karachi";
  const shippingAddress = shippingAddressDraft ?? customer?.addressLine ?? "";

  const hasRxItem = useMemo(
    () =>
      cart.some(
        (item) =>
          item.lensPackage.trim().toLowerCase() !== "frame only (demo lenses)",
      ),
    [cart],
  );

  const hasBankDetails = Boolean(
    payConfig.bankName ||
      payConfig.bankAccountTitle ||
      payConfig.bankAccountNumber,
  );
  const hasWalletDetails = Boolean(
    payConfig.walletProvider ||
      payConfig.walletAccountTitle ||
      payConfig.walletNumber,
  );

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Record<string, string | undefined> | null) => {
        if (!d) return;
        setPayConfig({
          whatsappNumber: d.whatsapp_number ?? "",
          shopName: d.shop_name ?? "Mehar for Eyes",
          bankName: d.bank_name ?? "",
          bankAccountTitle: d.bank_account_title ?? "",
          bankAccountNumber: d.bank_account_number ?? "",
          walletProvider: d.wallet_provider ?? "",
          walletAccountTitle: d.wallet_account_title ?? "",
          walletNumber: d.wallet_number ?? "",
          rxAdvanceNote: d.rx_advance_note ?? "",
        });
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (!customer) {
      return;
    }
    let cancelled = false;
    customerFetch("/api/customer/prescriptions")
      .then((r) => (r.ok ? r.json() : { prescriptions: [] }))
      .then((data: { prescriptions?: Prescription[] }) => {
        if (cancelled) return;
        const list = Array.isArray(data.prescriptions) ? data.prescriptions : [];
        setPrescriptions(list);
        const def = list.find((p) => p.isDefault) ?? list[0];
        setSelectedRxId(def ? def.id : "");
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [customer]);

  useEffect(() => {
    return () => {
      if (rxPreviewUrl) URL.revokeObjectURL(rxPreviewUrl);
    };
  }, [rxPreviewUrl]);

  useEffect(() => {
    return () => {
      if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
    };
  }, [receiptPreviewUrl]);

  async function handleSelectRxFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const msg = validateRawUploadFile(file);
    if (msg) {
      setError(`Prescription photo: ${msg}`);
      return;
    }
    setError(null);
    setProcessingRx(true);
    try {
      const compressed = await resizeImageToWebP(file);
      if (compressed.size > MAX_COMPRESSED_UPLOAD_BYTES) {
        setError(
          "Prescription photo is still larger than 2MB after compression. Please choose a smaller or cropped image.",
        );
        return;
      }
      setRxFile(compressed);
      setRxPreviewUrl(URL.createObjectURL(compressed));
    } catch {
      setError(
        "Prescription photo: Could not process this image. Please try another JPG, PNG, or WebP photo.",
      );
    } finally {
      setProcessingRx(false);
    }
  }

  function clearRxFile() {
    setRxFile(null);
    setRxPreviewUrl(null);
  }

  async function handleSelectReceiptFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const msg = validateRawUploadFile(file);
    if (msg) {
      setError(`Payment receipt: ${msg}`);
      return;
    }
    setError(null);
    setProcessingReceipt(true);
    try {
      const compressed = await resizeImageToWebP(file);
      if (compressed.size > MAX_COMPRESSED_UPLOAD_BYTES) {
        setError(
          "Payment receipt is still larger than 2MB after compression. Please choose a smaller or cropped image.",
        );
        return;
      }
      setReceiptFile(compressed);
      setReceiptPreviewUrl(URL.createObjectURL(compressed));
    } catch {
      setError(
        "Payment receipt: Could not process this image. Please try another JPG, PNG, or WebP photo.",
      );
    } finally {
      setProcessingReceipt(false);
    }
  }

  function clearReceiptFile() {
    setReceiptFile(null);
    setReceiptPreviewUrl(null);
  }

  async function copyText(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setCopiedField(null);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload: Record<string, unknown> = {
        customerName,
        customerPhone,
        customerEmail: customerEmail.trim(),
        shippingCity,
        shippingAddress,
        paymentMethod,
        notes,
        items: cart.map((item) => ({
          productId: item.productId,
          lensPackage: item.lensPackage,
          quantity: item.quantity,
        })),
      };

      if (hasRxItem && rxMode === "manual") {
        if (customer && selectedRxId) {
          payload.prescriptionId = selectedRxId;
        } else {
          payload.manualPrescription = {
            label: "Manual Prescription",
            ...manualRx,
          };
        }
      }

      const formData = new FormData();
      formData.append("payload", JSON.stringify(payload));
      if (hasRxItem && rxMode === "photo" && rxFile) {
        formData.append("rxImage", rxFile);
      }
      if (paymentMethod === "bank_transfer" && receiptFile) {
        formData.append("paymentReceipt", receiptFile);
      }

      const res = await customerFetch("/api/customer/orders", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        order?: Order;
      };
      if (!res.ok || !data.order) {
        setError(data.error ?? "Could not place order. Please review your details.");
        setSubmitting(false);
        return;
      }

      setPlacedOrder(data.order);
      clearCart();
      clearRxFile();
      clearReceiptFile();
      if (customer) {
        await refreshCustomer();
      }
    } catch {
      setError("Network error while placing order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!onlineOrderingEnabled) {
    const waLines = cart.map((item, idx) => {
      const unit = item.framePricePkr + item.lensPricePkr;
      return `${idx + 1}. ${item.productName} (${item.productBrand}) — ${item.lensPackage} ×${item.quantity} [PKR ${(unit * item.quantity).toLocaleString()}]`;
    });
    const waMessage =
      cart.length > 0
        ? `Hi ${payConfig.shopName} — I'd like to order:\n${waLines.join("\n")}\nEstimated Total: PKR ${cartSubtotal.toLocaleString()}`
        : `Hi ${payConfig.shopName} — I'd like to place an eyewear order.`;
    const pausedWaLink = tryBuildWhatsAppLink(waMessage, payConfig.whatsappNumber);

    return (
      <div className="mx-auto w-full max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-foreground/15 bg-background/95 p-8 shadow-md">
          <span className="inline-flex rounded-full bg-[#DCE2EC] px-3 py-1 font-mono text-[10px] font-bold tracking-widest text-foreground/75 uppercase">
            WhatsApp &amp; In-Store Ordering
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold text-foreground">
            Online Checkout is Currently Paused
          </h1>
          <p className="mt-2 text-sm text-foreground/70">
            Orders are handled directly by our opticians on WhatsApp or in
            person at the shop.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {pausedWaLink ? (
              <a
                href={pausedWaLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-full border border-[#5AA2E6] bg-[#5AA2E6] px-6 py-3 font-mono text-xs font-bold tracking-wider text-[#15181E] uppercase hover:bg-[#7EC0FF]"
              >
                Order on WhatsApp ↗
              </a>
            ) : null}
            <Link
              href="/collection"
              className="inline-flex items-center justify-center rounded-full bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
            >
              Browse Frames →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (placedOrder) {
    const itemLines = placedOrder.items.map((item, idx) => {
      const lineTotal = item.unitPricePkr * item.quantity;
      const brandPart = item.productBrand ? ` (${item.productBrand})` : "";
      return `${idx + 1}. ${item.productName}${brandPart} — ${item.lensPackage} ×${item.quantity} (PKR ${lineTotal.toLocaleString()})`;
    });
    const addressLine = placedOrder.shippingAddress
      ? `${placedOrder.shippingAddress}, ${placedOrder.shippingCity}`
      : placedOrder.shippingCity;
    const waParts = [
      `Hi ${payConfig.shopName} — I just placed order *${placedOrder.orderNumber}*.`,
      "",
      ...(itemLines.length > 0 ? ["*Items:*", ...itemLines, ""] : []),
      `*Total:* PKR ${placedOrder.totalPkr.toLocaleString()}`,
      `*Payment:* ${PAYMENT_METHOD_LABELS[placedOrder.paymentMethod]}`,
      `*Name:* ${placedOrder.customerName} (${placedOrder.customerPhone})`,
      addressLine ? `*Delivery:* ${addressLine}` : "",
    ].filter((line, idx, arr) => line !== "" || arr[idx - 1] !== "");
    const waLink = tryBuildWhatsAppLink(
      waParts.join("\n"),
      payConfig.whatsappNumber,
    );
    const payMeta =
      PAYMENT_STATUS_META[
        placedOrder.paymentStatus ??
          (placedOrder.paymentMethod === "cod" ? "cod" : "pending")
      ];

    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-12 sm:py-16">
        <div className="rounded-3xl border border-emerald-500/35 bg-background/95 p-6 shadow-xl sm:p-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-bold tracking-widest text-emerald-700 uppercase">
            ✓ Order Confirmed
          </span>
          <h1 className="mt-3 font-display text-3xl font-bold text-foreground">
            Thank you, {placedOrder.customerName}
          </h1>
          <p className="mt-2 text-sm text-foreground/75">
            Your order number is{" "}
            <span className="font-mono font-bold text-foreground">
              {placedOrder.orderNumber}
            </span>
            . Save it along with your phone number to track progress anytime.
          </p>

          <div className="mt-6 rounded-2xl border border-foreground/12 bg-[#DCE2EC]/65 p-4 text-xs space-y-2.5">
            {placedOrder.items.length > 0 ? (
              <ul className="space-y-1.5 border-b border-foreground/10 pb-2.5">
                {placedOrder.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">
                        {item.productName} × {item.quantity}
                      </p>
                      <p className="text-[11px] text-foreground/65">
                        {item.lensPackage}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-semibold text-foreground">
                      PKR {(item.unitPricePkr * item.quantity).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex justify-between">
              <span className="text-foreground/65">Order Total</span>
              <span className="font-mono font-bold">
                PKR {placedOrder.totalPkr.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-foreground/65">Payment</span>
              <div className="flex items-center gap-2">
                <span className="font-semibold">
                  {PAYMENT_METHOD_LABELS[placedOrder.paymentMethod]}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${payMeta.badgeClass}`}
                >
                  {payMeta.label}
                </span>
              </div>
            </div>
            {placedOrder.hasRxImage || placedOrder.hasPaymentReceipt ? (
              <div className="flex flex-wrap gap-2 border-t border-foreground/10 pt-2.5">
                {placedOrder.hasRxImage ? (
                  <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
                    ✓ Prescription Photo Attached
                  </span>
                ) : null}
                {placedOrder.hasPaymentReceipt ? (
                  <span className="rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700">
                    ✓ Payment Receipt Uploaded
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/track?order=${encodeURIComponent(placedOrder.orderNumber)}`}
              className="inline-flex items-center justify-center rounded-full bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
            >
              Track Order Status →
            </Link>
            {customer ? (
              <Link
                href="/account?tab=orders"
                className="inline-flex items-center justify-center rounded-full border border-foreground/20 bg-surface px-5 py-3 font-mono text-xs font-bold tracking-wider text-foreground uppercase hover:border-accent hover:text-accent"
              >
                View in Client Portal
              </Link>
            ) : null}
            {waLink ? (
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-full border border-foreground/15 bg-background px-5 py-3 font-mono text-[11px] font-semibold tracking-wider text-foreground/75 uppercase hover:border-[#5AA2E6] hover:text-foreground"
              >
                Share Order on WhatsApp ↗
              </a>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (!cartLoaded || authLoading) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-14">
        <div className="h-72 animate-pulse rounded-3xl bg-foreground/10" />
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-foreground/15 bg-background/95 p-8 shadow-md">
          <h1 className="font-display text-2xl font-bold text-foreground">
            Your optical bag is empty
          </h1>
          <p className="mt-2 text-sm text-foreground/70">
            Select a frame and lens package from our collection before checking
            out.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/collection"
              className="inline-flex items-center justify-center rounded-full bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
            >
              Browse Collection →
            </Link>
            <Link
              href="/track"
              className="inline-flex items-center justify-center rounded-full border border-foreground/20 bg-surface px-5 py-3 font-mono text-xs font-semibold tracking-wider text-foreground uppercase hover:border-accent"
            >
              Track Existing Order
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const supportWaHref = tryBuildWhatsAppLink(
    `Hi ${payConfig.shopName} — I need help completing my checkout (PKR ${cartSubtotal.toLocaleString()}).`,
    payConfig.whatsappNumber,
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/collection"
            className="font-mono text-xs font-semibold tracking-wider text-accent uppercase hover:underline"
          >
            ← Continue Browsing
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Checkout
          </h1>
          <p className="mt-1 text-sm text-foreground/65">
            Complete your eyewear &amp; prescription order directly on our site
            — no account required.
          </p>
        </div>

        {!customer && features.showCustomerPortal ? (
          <Link
            href="/account/login?next=/account/checkout"
            className="rounded-full border border-foreground/15 bg-surface px-4 py-2 font-mono text-[10.5px] font-semibold text-foreground/80 transition hover:border-accent hover:text-accent"
          >
            Have an account? Sign in to use saved Rx &amp; track in portal →
          </Link>
        ) : null}
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-3xl border border-foreground/15 bg-background/95 p-5 shadow-md sm:p-8 lg:col-span-7"
        >
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          ) : null}

          {/* Step 1: Contact & Delivery */}
          <div>
            <h2 className="font-display text-xl font-bold text-foreground">
              1. Delivery &amp; Contact Details
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase">
                  Recipient Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerNameDraft(e.target.value)}
                  placeholder="Full name"
                  className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-3.5 text-sm"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase">
                  Phone / WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhoneDraft(e.target.value)}
                  placeholder="0300-1234567"
                  className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-3.5 text-sm"
                />
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase">
                  Street Address{" "}
                  {requiresShippingAddress ? "*" : "(Optional for pickup)"}
                </label>
                <input
                  type="text"
                  required={requiresShippingAddress}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddressDraft(e.target.value)}
                  placeholder="House / Flat, Street, Block / Area"
                  className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-3.5 text-sm"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase">
                  City
                </label>
                <input
                  type="text"
                  value={shippingCity}
                  onChange={(e) => setShippingCityDraft(e.target.value)}
                  className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-3.5 text-sm"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase">
                Email (Optional)
              </label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmailDraft(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-3.5 text-sm"
              />
            </div>
          </div>

          {/* Step 2: Prescription Capture */}
          <div className="border-t border-foreground/12 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-foreground">
                2. Eye Prescription
              </h2>
              {customer ? (
                <Link
                  href="/account?tab=prescriptions"
                  className="font-mono text-[10px] font-bold text-accent uppercase hover:underline"
                >
                  Manage Rx Vault →
                </Link>
              ) : null}
            </div>

            {!hasRxItem ? (
              <p className="mt-2 rounded-xl border border-foreground/10 bg-surface px-3.5 py-2.5 text-xs text-foreground/70">
                Frame Only selected — no prescription needed.
              </p>
            ) : (
              <div className="mt-3 space-y-4">
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      {
                        id: "photo",
                        title: "Upload Photo",
                        sub: "Recommended · Slip photo",
                      },
                      {
                        id: "manual",
                        title:
                          customer && prescriptions.length > 0
                            ? "Saved Rx / Manual"
                            : "Enter Manually",
                        sub:
                          customer && prescriptions.length > 0
                            ? "Use Rx Vault or type power"
                            : "OD / OS & PD values",
                      },
                      {
                        id: "later",
                        title: "Share Later",
                        sub: "Walk-in test or later",
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRxModeDraft(opt.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        rxMode === opt.id
                          ? "border-[#2B6CB0] bg-[#D8ECFF]/65 text-[#15181E] ring-1 ring-[#2B6CB0]"
                          : "border-foreground/15 bg-surface text-foreground/80 hover:border-foreground/30"
                      }`}
                    >
                      <span className="block text-xs font-bold">
                        {opt.title}
                      </span>
                      <span className="mt-0.5 block text-[11px] opacity-75">
                        {opt.sub}
                      </span>
                    </button>
                  ))}
                </div>

                {rxMode === "photo" ? (
                  <div className="rounded-2xl border border-dashed border-foreground/25 bg-surface/70 p-4">
                    {processingRx ? (
                      <div className="flex flex-col items-center justify-center py-4 text-center">
                        <span className="font-mono text-xs font-bold text-accent uppercase">
                          Compressing photo…
                        </span>
                        <span className="mt-1 text-[11px] text-foreground/65">
                          Optimizing to WebP for fast, reliable upload.
                        </span>
                      </div>
                    ) : rxPreviewUrl ? (
                      <div className="flex flex-wrap items-center gap-4">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={rxPreviewUrl}
                          alt="Prescription preview"
                          className="h-24 w-24 rounded-xl border border-foreground/15 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-foreground">
                            {rxFile?.name}
                            {rxFile ? (
                              <span className="ml-1.5 font-mono text-[10px] font-normal text-foreground/60">
                                ({formatFileSizeKb(rxFile.size)})
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-[11px] text-foreground/60">
                            Stored privately for our optician &amp; lab only.
                          </p>
                          <div className="mt-2.5 flex gap-2">
                            <label className="cursor-pointer rounded-full border border-foreground/20 bg-background px-3 py-1 font-mono text-[10px] font-semibold uppercase hover:border-accent">
                              Replace
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                disabled={processingRx}
                                onChange={handleSelectRxFile}
                                className="sr-only"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={clearRxFile}
                              className="rounded-full border border-red-500/35 px-3 py-1 font-mono text-[10px] font-semibold text-red-600 uppercase hover:bg-red-500/10"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <label className="flex cursor-pointer flex-col items-center justify-center py-4 text-center">
                        <span className="rounded-full bg-[#15181E] px-4 py-2 font-mono text-[11px] font-bold text-[#99CEFF] uppercase">
                          Choose Prescription Photo
                        </span>
                        <span className="mt-2 text-xs text-foreground/65">
                          JPG, PNG, or WebP · Max 20MB (auto-compressed to WebP
                          &le; 2MB)
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={processingRx}
                          onChange={handleSelectRxFile}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>
                ) : null}

                {rxMode === "manual" ? (
                  <div className="space-y-3 rounded-2xl border border-foreground/15 bg-surface/70 p-4">
                    {customer && prescriptions.length > 0 ? (
                      <div>
                        <label className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase">
                          Use Saved Rx Vault Entry (Optional)
                        </label>
                        <select
                          value={selectedRxId}
                          onChange={(e) => setSelectedRxId(e.target.value)}
                          className="mt-1.5 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-xs"
                        >
                          <option value="">Enter new values manually below</option>
                          {prescriptions.map((rx) => (
                            <option key={rx.id} value={rx.id}>
                              {rx.label} (OD {rx.odSph || "—"} / OS{" "}
                              {rx.osSph || "—"}
                              {rx.pd ? `, PD ${rx.pd}` : ""})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    {!(customer && selectedRxId) ? (
                      <>
                        <div>
                          <p className="font-mono text-[10px] font-bold tracking-wider text-accent uppercase">
                            Right Eye (OD)
                          </p>
                          <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {(
                              [
                                ["odSph", "SPH"],
                                ["odCyl", "CYL"],
                                ["odAxis", "AXIS"],
                                ["odAdd", "ADD"],
                              ] as const
                            ).map(([key, label]) => (
                              <input
                                key={key}
                                type="text"
                                placeholder={label}
                                aria-label={`Right Eye ${label}`}
                                value={manualRx[key]}
                                onChange={(e) =>
                                  setManualRx((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                className="min-h-10 rounded-lg border border-foreground/20 bg-background px-2.5 text-xs"
                              />
                            ))}
                          </div>
                        </div>

                        <div>
                          <p className="font-mono text-[10px] font-bold tracking-wider text-accent uppercase">
                            Left Eye (OS)
                          </p>
                          <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {(
                              [
                                ["osSph", "SPH"],
                                ["osCyl", "CYL"],
                                ["osAxis", "AXIS"],
                                ["osAdd", "ADD"],
                              ] as const
                            ).map(([key, label]) => (
                              <input
                                key={key}
                                type="text"
                                placeholder={label}
                                aria-label={`Left Eye ${label}`}
                                value={manualRx[key]}
                                onChange={(e) =>
                                  setManualRx((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                className="min-h-10 rounded-lg border border-foreground/20 bg-background px-2.5 text-xs"
                              />
                            ))}
                          </div>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            placeholder="PD (e.g. 63mm)"
                            aria-label="Pupillary Distance"
                            value={manualRx.pd}
                            onChange={(e) =>
                              setManualRx((prev) => ({
                                ...prev,
                                pd: e.target.value,
                              }))
                            }
                            className="min-h-10 rounded-lg border border-foreground/20 bg-background px-2.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Notes (optional)"
                            aria-label="Prescription Notes"
                            value={manualRx.notes}
                            onChange={(e) =>
                              setManualRx((prev) => ({
                                ...prev,
                                notes: e.target.value,
                              }))
                            }
                            className="min-h-10 rounded-lg border border-foreground/20 bg-background px-2.5 text-xs sm:col-span-2"
                          />
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : null}

                {rxMode === "later" ? (
                  <p className="rounded-xl border border-foreground/10 bg-surface px-3.5 py-2.5 text-xs text-foreground/70">
                    No problem — place your order now and share your
                    prescription later or walk in for an eye check.
                  </p>
                ) : null}
              </div>
            )}
          </div>

          {/* Step 3: Payment & Fulfilment */}
          <div className="border-t border-foreground/12 pt-5">
            <h2 className="font-display text-xl font-bold text-foreground">
              3. Payment Method
            </h2>

            {hasRxItem && payConfig.rxAdvanceNote ? (
              <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-foreground/85">
                <span className="font-semibold text-amber-800">Note: </span>
                {payConfig.rxAdvanceNote}
              </div>
            ) : null}

            <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {(["cod", "bank_transfer", "pay_at_shop"] as PaymentMethod[]).map(
                (method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`rounded-xl border p-3 text-left text-xs transition ${
                      paymentMethod === method
                        ? "border-[#2B6CB0] bg-[#D8ECFF]/65 font-bold text-[#15181E] ring-1 ring-[#2B6CB0]"
                        : "border-foreground/15 bg-surface text-foreground/80 hover:border-foreground/30"
                    }`}
                  >
                    {PAYMENT_METHOD_LABELS[method]}
                  </button>
                ),
              )}
            </div>

            {paymentMethod === "bank_transfer" ? (
              <div className="mt-4 space-y-4 rounded-2xl border border-[#2B6CB0]/30 bg-[#D8ECFF]/35 p-4">
                {hasBankDetails || hasWalletDetails ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {hasBankDetails ? (
                      <div className="rounded-xl border border-foreground/12 bg-background p-3.5 text-xs">
                        <p className="font-mono text-[10px] font-bold tracking-wider text-accent uppercase">
                          Bank Transfer
                        </p>
                        {payConfig.bankName ? (
                          <p className="mt-1 font-bold text-foreground">
                            {payConfig.bankName}
                          </p>
                        ) : null}
                        {payConfig.bankAccountTitle ? (
                          <p className="text-foreground/75">
                            Title: {payConfig.bankAccountTitle}
                          </p>
                        ) : null}
                        {payConfig.bankAccountNumber ? (
                          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-surface px-2.5 py-1.5">
                            <span className="break-all font-mono text-[11px] font-semibold">
                              {payConfig.bankAccountNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void copyText(
                                  "bank",
                                  payConfig.bankAccountNumber,
                                )
                              }
                              className="shrink-0 font-mono text-[10px] font-bold text-accent uppercase hover:underline"
                            >
                              {copiedField === "bank" ? "Copied" : "Copy"}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {hasWalletDetails ? (
                      <div className="rounded-xl border border-foreground/12 bg-background p-3.5 text-xs">
                        <p className="font-mono text-[10px] font-bold tracking-wider text-accent uppercase">
                          {payConfig.walletProvider || "Mobile Wallet"}
                        </p>
                        {payConfig.walletAccountTitle ? (
                          <p className="mt-1 font-bold text-foreground">
                            {payConfig.walletAccountTitle}
                          </p>
                        ) : null}
                        {payConfig.walletNumber ? (
                          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-surface px-2.5 py-1.5">
                            <span className="font-mono text-[11px] font-semibold">
                              {payConfig.walletNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void copyText("wallet", payConfig.walletNumber)
                              }
                              className="shrink-0 font-mono text-[10px] font-bold text-accent uppercase hover:underline"
                            >
                              {copiedField === "wallet" ? "Copied" : "Copy"}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs text-foreground/75">
                    Transfer details will be confirmed after you place your
                    order, or message our desk for account details.
                  </p>
                )}

                <div className="rounded-xl border border-dashed border-foreground/25 bg-background/80 p-3.5">
                  <p className="font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase">
                    Upload Payment Receipt Screenshot (Optional)
                  </p>
                  {processingReceipt ? (
                    <p className="mt-2 font-mono text-[11px] font-bold text-accent uppercase">
                      Compressing receipt…
                    </p>
                  ) : receiptPreviewUrl ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={receiptPreviewUrl}
                        alt="Payment receipt preview"
                        className="h-16 w-16 rounded-lg border border-foreground/15 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold">
                          {receiptFile?.name}
                          {receiptFile ? (
                            <span className="ml-1.5 font-mono text-[10px] font-normal text-foreground/60">
                              ({formatFileSizeKb(receiptFile.size)})
                            </span>
                          ) : null}
                        </p>
                        <div className="mt-1.5 flex gap-2">
                          <label className="cursor-pointer rounded-full border border-foreground/20 px-3 py-0.5 font-mono text-[10px] font-semibold uppercase hover:border-accent">
                            Replace
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              disabled={processingReceipt}
                              onChange={handleSelectReceiptFile}
                              className="sr-only"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={clearReceiptFile}
                            className="rounded-full border border-red-500/35 px-3 py-0.5 font-mono text-[10px] font-semibold text-red-600 uppercase"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-foreground/20 bg-surface px-4 py-1.5 font-mono text-[10.5px] font-semibold uppercase transition hover:border-accent hover:text-accent">
                      <span>
                        Attach Receipt (JPG / PNG / WebP · Auto-compressed &le;
                        2MB)
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={processingReceipt}
                        onChange={handleSelectReceiptFile}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>
              </div>
            ) : null}

            <div className="mt-4">
              <label className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase">
                Order Notes (Tint, PD, Delivery Timing)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any special lens or fitting notes…"
                className="mt-1.5 block w-full rounded-xl border border-foreground/20 bg-surface p-3 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || isProcessingImage}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-[#5AA2E6] bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-[0.14em] text-[#F4F2EC] uppercase shadow-lg transition hover:bg-[#5AA2E6] hover:text-[#15181E] disabled:opacity-50"
          >
            {isProcessingImage
              ? "Processing image…"
              : submitting
                ? "Placing Order…"
                : `Place Order · PKR ${cartSubtotal.toLocaleString()} →`}
          </button>

          {supportWaHref ? (
            <p className="text-center text-xs text-foreground/60">
              Need help before placing your order?{" "}
              <a
                href={supportWaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent hover:underline"
              >
                Ask on WhatsApp ↗
              </a>
            </p>
          ) : null}
        </form>

        {/* Order Summary */}
        <aside className="lg:col-span-5">
          <div className="sticky top-24 rounded-3xl border border-foreground/15 bg-[#15181E] p-6 text-[#F4F2EC] shadow-xl">
            <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#82C3FF] uppercase">
              Order Summary ({cart.length})
            </p>
            <ul className="mt-4 divide-y divide-white/10">
              {cart.map((item) => {
                const lineTotal =
                  (item.framePricePkr + item.lensPricePkr) * item.quantity;
                return (
                  <li key={item.key} className="flex gap-3 py-3.5">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-white">
                      <ProductImage
                        src={
                          item.productImage || "/images/products/aviator-gold.jpg"
                        }
                        alt={item.productName}
                        fill
                        sizes="56px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-sm font-bold">
                        {item.productName} × {item.quantity}
                      </p>
                      <p className="truncate font-mono text-[10px] text-[#99CEFF]">
                        {item.lensPackage}
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-semibold text-[#F4F2EC]">
                        PKR {lineTotal.toLocaleString()}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-4">
              <span className="font-mono text-xs text-[#CBD2DC] uppercase">
                Total Payable
              </span>
              <span className="font-display text-2xl font-bold text-[#82C3FF]">
                PKR {cartSubtotal.toLocaleString()}
              </span>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-[#CBD2DC]/80">
              Prices are verified on our server when you place your order. Track
              your lab &amp; delivery status anytime on{" "}
              <Link href="/track" className="text-[#82C3FF] underline">
                /track
              </Link>
              .
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
