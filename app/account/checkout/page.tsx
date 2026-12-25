"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { useCustomer } from "@/components/CustomerProvider";
import { ProductImage } from "@/components/ProductImage";
import {
  customerFetch,
  PAYMENT_METHOD_LABELS,
  type Order,
  type PaymentMethod,
  type Prescription,
} from "@/lib/customer-types";
import { tryBuildWhatsAppLink } from "@/lib/whatsapp";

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

  const onlineOrderingEnabled =
    features.showCustomerPortal && features.showOnlineOrdering;

  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [selectedRxId, setSelectedRxId] = useState<string>("");
  const [customerNameDraft, setCustomerNameDraft] = useState<string | null>(null);
  const [customerPhoneDraft, setCustomerPhoneDraft] = useState<string | null>(null);
  const [shippingCityDraft, setShippingCityDraft] = useState<string | null>(null);
  const [shippingAddressDraft, setShippingAddressDraft] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [notes, setNotes] = useState("");
  const [shopWhatsapp, setShopWhatsapp] = useState("");
  const [shopName, setShopName] = useState("Mehar for Eyes");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  const customerName = customerNameDraft ?? customer?.fullName ?? "";
  const customerPhone = customerPhoneDraft ?? customer?.phone ?? "";
  const shippingCity = shippingCityDraft ?? customer?.city ?? "Karachi";
  const shippingAddress = shippingAddressDraft ?? customer?.addressLine ?? "";

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { whatsapp_number?: string; shop_name?: string } | null) => {
        if (d?.whatsapp_number) setShopWhatsapp(d.whatsapp_number);
        if (d?.shop_name) setShopName(d.shop_name);
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (!customer) return;
    customerFetch("/api/customer/prescriptions")
      .then((r) => (r.ok ? r.json() : { prescriptions: [] }))
      .then((data: { prescriptions?: Prescription[] }) => {
        const list = Array.isArray(data.prescriptions) ? data.prescriptions : [];
        setPrescriptions(list);
        const def = list.find((p) => p.isDefault);
        if (def) setSelectedRxId(def.id);
      })
      .catch(() => null);
  }, [customer]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await customerFetch("/api/customer/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          shippingCity,
          shippingAddress,
          paymentMethod,
          prescriptionId: selectedRxId,
          notes,
          items: cart.map((item) => ({
            productId: item.productId,
            lensPackage: item.lensPackage,
            lensPricePkr: item.lensPricePkr,
            quantity: item.quantity,
          })),
        }),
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
      await refreshCustomer();
    } catch {
      setError("Network error while placing order.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!onlineOrderingEnabled) {
    const waLines = cart.map((item, idx) => {
      const unit = item.framePricePkr + item.lensPricePkr;
      return `${idx + 1}. ${item.productName} (${item.productBrand}) — ${item.lensPackage} x${item.quantity} [PKR ${(unit * item.quantity).toLocaleString()}]`;
    });
    const waMessage =
      cart.length > 0
        ? `Hi ${shopName} — I'd like to order:\n${waLines.join("\n")}\nEstimated Total: PKR ${cartSubtotal.toLocaleString()}`
        : `Hi ${shopName} — I'd like to place an eyewear order.`;
    const pausedWaLink = tryBuildWhatsAppLink(waMessage, shopWhatsapp);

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
      `Hi ${shopName} — I just placed order *${placedOrder.orderNumber}*.`,
      "",
      ...(itemLines.length > 0 ? ["*Items:*", ...itemLines, ""] : []),
      `*Total:* PKR ${placedOrder.totalPkr.toLocaleString()}`,
      `*Payment:* ${PAYMENT_METHOD_LABELS[placedOrder.paymentMethod]}`,
      `*Name:* ${placedOrder.customerName} (${placedOrder.customerPhone})`,
      addressLine ? `*Delivery:* ${addressLine}` : "",
    ].filter((line, idx, arr) => line !== "" || arr[idx - 1] !== "");
    const waLink = tryBuildWhatsAppLink(waParts.join("\n"), shopWhatsapp);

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
            Your optical order{" "}
            <span className="font-mono font-bold text-foreground">
              {placedOrder.orderNumber}
            </span>{" "}
            has been recorded and is now visible in your Client Portal.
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
            <div className="flex justify-between">
              <span className="text-foreground/65">Payment Method</span>
              <span className="font-semibold">
                {PAYMENT_METHOD_LABELS[placedOrder.paymentMethod]}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-foreground/65">Items</span>
              <span className="font-semibold">{placedOrder.items.length}</span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/account?tab=orders"
              className="inline-flex items-center justify-center rounded-full bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
            >
              Track Order in Portal →
            </Link>
            {waLink ? (
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-full border border-[#5AA2E6] bg-[#D8ECFF] px-6 py-3 font-mono text-xs font-bold tracking-wider text-[#15181E] uppercase hover:bg-[#5AA2E6]"
              >
                Message {placedOrder.orderNumber} on WhatsApp ↗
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
            Select a frame and lens package from our archive before checking out.
          </p>
          <Link
            href="/collection"
            className="mt-6 inline-flex items-center justify-center rounded-full bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
          >
            Browse Frames →
          </Link>
        </div>
      </div>
    );
  }

  if (!authLoading && !customer) {
    const guestLines = cart.map((item, idx) => {
      const unit = item.framePricePkr + item.lensPricePkr;
      return `${idx + 1}. ${item.productName} (${item.productBrand}) — ${item.lensPackage} ×${item.quantity} (PKR ${(unit * item.quantity).toLocaleString()})`;
    });
    const guestWaLink = tryBuildWhatsAppLink(
      `Hi ${shopName} — I'd like to order:\n${guestLines.join("\n")}\nEstimated Total: PKR ${cartSubtotal.toLocaleString()}`,
      shopWhatsapp,
    );

    return (
      <div className="mx-auto w-full max-w-xl px-4 py-14">
        <div className="rounded-3xl border border-foreground/15 bg-background/95 p-6 text-center shadow-xl sm:p-8">
          <span className="inline-flex rounded-full bg-[#D8ECFF] px-3 py-1 font-mono text-[10px] font-bold tracking-widest text-[#2B6CB0] uppercase">
            Client Sign-In Required
          </span>
          <h1 className="mt-3 font-display text-3xl font-bold text-foreground">
            Sign in to place &amp; track your order
          </h1>
          <p className="mt-2 text-sm text-foreground/70">
            Your bag ({cart.length} {cart.length === 1 ? "item" : "items"}, PKR{" "}
            {cartSubtotal.toLocaleString()}) is saved. Sign in or create a free
            client account to attach your prescription and track lab progress.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/account/login?next=/account/checkout"
              className="inline-flex items-center justify-center rounded-full bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
            >
              Sign In →
            </Link>
            <Link
              href="/account/signup?next=/account/checkout"
              className="inline-flex items-center justify-center rounded-full border border-foreground/20 bg-surface px-6 py-3 font-mono text-xs font-bold tracking-wider text-foreground uppercase hover:border-accent"
            >
              Create Account
            </Link>
          </div>
          {guestWaLink ? (
            <div className="mt-5 border-t border-foreground/10 pt-4">
              <a
                href={guestWaLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-full border border-[#5AA2E6] bg-[#D8ECFF] px-5 py-2.5 font-mono text-[11px] font-bold tracking-wider text-[#15181E] uppercase transition hover:bg-[#5AA2E6]"
              >
                Order via WhatsApp Instead ↗
              </a>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="mb-6">
        <Link
          href="/collection"
          className="font-mono text-xs font-semibold tracking-wider text-accent uppercase hover:underline"
        >
          ← Continue Browsing
        </Link>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Optical Checkout
        </h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-3xl border border-foreground/15 bg-background/95 p-6 shadow-md lg:col-span-7 sm:p-8"
        >
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          ) : null}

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
                  Street Address {paymentMethod === "cod" ? "*" : "(Optional for pickup)"}
                </label>
                <input
                  type="text"
                  required={paymentMethod === "cod"}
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
          </div>

          <div className="border-t border-foreground/12 pt-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-foreground">
                2. Attach Eye Prescription (Optional)
              </h2>
              <Link
                href="/account?tab=prescriptions"
                className="font-mono text-[10px] font-bold text-accent uppercase hover:underline"
              >
                Manage Rx Vault →
              </Link>
            </div>

            {prescriptions.length === 0 ? (
              <p className="mt-2 text-xs text-foreground/65">
                No saved prescriptions yet. You can still place your order and
                share your prescription later via WhatsApp or in-store eye test.
              </p>
            ) : (
              <select
                value={selectedRxId}
                onChange={(e) => setSelectedRxId(e.target.value)}
                className="mt-3 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-3.5 text-sm"
              >
                <option value="">No prescription attached / Share later</option>
                {prescriptions.map((rx) => (
                  <option key={rx.id} value={rx.id}>
                    {rx.label} (OD {rx.odSph || "—"} / OS {rx.osSph || "—"}
                    {rx.pd ? `, PD ${rx.pd}` : ""})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="border-t border-foreground/12 pt-5">
            <h2 className="font-display text-xl font-bold text-foreground">
              3. Payment &amp; Fulfilment
            </h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {(["cod", "pay_at_shop", "whatsapp_confirm"] as PaymentMethod[]).map(
                (method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`rounded-xl border p-3 text-left text-xs transition ${
                      paymentMethod === method
                        ? "border-[#2B6CB0] bg-[#D8ECFF]/60 font-bold text-[#15181E] ring-1 ring-[#2B6CB0]"
                        : "border-foreground/15 bg-surface text-foreground/80 hover:border-foreground/30"
                    }`}
                  >
                    {PAYMENT_METHOD_LABELS[method]}
                  </button>
                ),
              )}
            </div>

            <div className="mt-4">
              <label className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase">
                Order Notes (PD, tint, delivery timing)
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
            disabled={submitting}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-[#5AA2E6] bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-[0.14em] text-[#F4F2EC] uppercase shadow-lg transition hover:bg-[#5AA2E6] hover:text-[#15181E] disabled:opacity-50"
          >
            {submitting
              ? "Placing Order…"
              : `Place Order · PKR ${cartSubtotal.toLocaleString()} →`}
          </button>
        </form>

        {/* Order Summary */}
        <aside className="lg:col-span-5">
          <div className="rounded-3xl border border-foreground/15 bg-[#15181E] p-6 text-[#F4F2EC] shadow-xl">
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
                        src={item.productImage || "/images/products/aviator-gold.jpg"}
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
            <div className="mt-4 border-t border-white/15 pt-4 flex items-center justify-between">
              <span className="font-mono text-xs uppercase text-[#CBD2DC]">
                Total Payable
              </span>
              <span className="font-display text-2xl font-bold text-[#82C3FF]">
                PKR {cartSubtotal.toLocaleString()}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
