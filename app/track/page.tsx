"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useState } from "react";
import { ProductImage } from "@/components/ProductImage";
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  type TrackedOrder,
} from "@/lib/customer-types";

const STEPS = ["Pending", "Confirmed", "In Lab", "Ready", "Delivered"] as const;

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const initialOrder = searchParams.get("order") ?? "";
  return <TrackOrderInner key={initialOrder} initialOrder={initialOrder} />;
}

function TrackOrderInner({ initialOrder }: { initialOrder: string }) {
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setOrder(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: orderNumber.trim(),
          phone: phone.trim(),
        }),
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        order?: TrackedOrder;
      };
      if (!res.ok || !data.order) {
        setError(
          data.error ??
            "Order not found. Please check your Order Number and Phone Number.",
        );
        return;
      }
      setOrder(data.order);
    } catch {
      setError("Network error while looking up your order.");
    } finally {
      setLoading(false);
    }
  }

  const meta = order ? ORDER_STATUS_META[order.status] : null;
  const payMeta = order
    ? PAYMENT_STATUS_META[
        order.paymentStatus ??
          (order.paymentMethod === "cod" ? "cod" : "pending")
      ]
    : null;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <div className="text-center">
        <p className="font-mono text-[10.5px] font-semibold tracking-[0.22em] text-accent uppercase">
          [LIVE ORDER TRACKER]
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Track Your Order
        </h1>
        <p className="mt-2 text-sm text-foreground/70">
          Enter your order number (e.g. <span className="font-mono">MFE-20261227-XXXX</span>) and the phone number used at checkout.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 rounded-3xl border border-foreground/15 bg-background/95 p-5 shadow-md sm:p-7"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="track-order-number"
              className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase"
            >
              Order Number *
            </label>
            <input
              id="track-order-number"
              type="text"
              required
              placeholder="MFE-20261227-XXXX"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-3.5 font-mono text-sm uppercase"
            />
          </div>
          <div>
            <label
              htmlFor="track-phone"
              className="block font-mono text-[10px] font-bold tracking-wider text-foreground/70 uppercase"
            >
              Phone Number *
            </label>
            <input
              id="track-phone"
              type="tel"
              required
              placeholder="0300-1234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-3.5 text-sm"
            />
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#15181E] px-6 py-2.5 font-mono text-xs font-bold tracking-[0.14em] text-[#F4F2EC] uppercase transition hover:bg-accent disabled:opacity-50"
        >
          {loading ? "Checking Status…" : "Track Order →"}
        </button>
      </form>

      {order && meta && payMeta ? (
        <div className="mt-8 rounded-3xl border border-foreground/15 bg-surface p-6 shadow-md sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-foreground/10 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-base font-bold text-foreground">
                  {order.orderNumber}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${payMeta.badgeClass}`}
                >
                  {payMeta.label}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-foreground/65">
                {order.customerName} · {order.shippingCity} ·{" "}
                {new Date(order.createdAt).toLocaleDateString("en-PK", {
                  dateStyle: "medium",
                })}
              </p>
              <p className="mt-0.5 text-xs text-foreground/60">
                Payment: {PAYMENT_METHOD_LABELS[order.paymentMethod]}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[10px] text-foreground/55 uppercase">
                Order Total
              </p>
              <p className="font-display text-2xl font-bold text-foreground">
                PKR {order.totalPkr.toLocaleString()}
              </p>
            </div>
          </div>

          {meta.stepIndex >= 0 ? (
            <div className="mt-5 grid grid-cols-5 gap-1.5">
              {STEPS.map((step, idx) => {
                const reached = idx <= meta.stepIndex;
                return (
                  <div key={step} className="text-center">
                    <div
                      className={`h-2 rounded-full ${
                        reached ? "bg-[#5AA2E6]" : "bg-foreground/12"
                      }`}
                    />
                    <p
                      className={`mt-1.5 font-mono text-[9px] uppercase ${
                        reached
                          ? "font-bold text-[#2B6CB0]"
                          : "text-foreground/45"
                      }`}
                    >
                      {step}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : null}

          {order.adminNotes ? (
            <div className="mt-5 rounded-2xl border border-[#5AA2E6]/35 bg-background px-4 py-3 text-sm">
              <p className="font-mono text-[10px] font-bold tracking-wider text-[#2B6CB0] uppercase">
                Optician Update
              </p>
              <p className="mt-1 text-foreground/85">{order.adminNotes}</p>
            </div>
          ) : null}

          {order.hasRxImage ||
          order.hasPrescription ||
          order.hasPaymentReceipt ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {order.hasRxImage ? (
                <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
                  ✓ Rx Photo On File
                </span>
              ) : null}
              {order.hasPrescription ? (
                <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
                  ✓ Prescription Specs Attached
                </span>
              ) : null}
              {order.hasPaymentReceipt ? (
                <span className="rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700">
                  ✓ Payment Receipt Received
                </span>
              ) : null}
            </div>
          ) : null}

          <ul className="mt-5 divide-y divide-foreground/10">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-foreground/10 bg-white">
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
                  <Link
                    href={`/collection/${item.productSlug}`}
                    className="font-display text-sm font-bold text-foreground hover:text-accent"
                  >
                    {item.productName} × {item.quantity}
                  </Link>
                  <p className="font-mono text-[10.5px] text-[#2B6CB0]">
                    {item.lensPackage}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold text-foreground">
                  PKR {(item.unitPricePkr * item.quantity).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-3xl px-4 py-16">
          <div className="h-64 animate-pulse rounded-3xl bg-foreground/10" />
        </div>
      }
    >
      <TrackOrderContent />
    </Suspense>
  );
}
