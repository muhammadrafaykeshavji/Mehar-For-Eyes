"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ProductImage } from "@/components/ProductImage";
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  type Order,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/customer-types";
import { tryBuildWhatsAppLink } from "@/lib/whatsapp";

const STATUS_OPTIONS: OrderStatus[] = [
  "pending",
  "confirmed",
  "in_lab",
  "ready",
  "delivered",
  "cancelled",
];

const PAYMENT_STATUS_OPTIONS: PaymentStatus[] = [
  "cod",
  "pending",
  "receipt_uploaded",
  "verified",
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [draftStatus, setDraftStatus] = useState<Record<string, OrderStatus>>({});
  const [draftPaymentStatus, setDraftPaymentStatus] = useState<Record<string, PaymentStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkoutStatus, setCheckoutStatus] = useState<{
    portal: boolean;
    ordering: boolean;
  } | null>(null);

  const loadOrders = useCallback(async () => {
    try {
      const [res, settingsRes] = await Promise.all([
        fetch("/api/admin/orders", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/admin/settings", {
          credentials: "include",
          cache: "no-store",
        }).catch(() => null),
      ]);
      if (settingsRes?.ok) {
        const sData = (await settingsRes.json().catch(() => null)) as {
          show_customer_portal?: boolean;
          show_online_ordering?: boolean;
        } | null;
        if (sData) {
          setCheckoutStatus({
            portal: sData.show_customer_portal ?? true,
            ordering: sData.show_online_ordering ?? true,
          });
        }
      }
      if (!res.ok) {
        setError("Could not load customer orders.");
        return;
      }
      setError(null);
      const data = (await res.json()) as { orders?: Order[] };
      const list = Array.isArray(data.orders) ? data.orders : [];
      setOrders(list);
      const st: Record<string, OrderStatus> = {};
      const pst: Record<string, PaymentStatus> = {};
      const nt: Record<string, string> = {};
      for (const o of list) {
        st[o.id] = o.status;
        pst[o.id] = o.paymentStatus ?? (o.paymentMethod === "cod" ? "cod" : "pending");
        nt[o.id] = o.adminNotes;
      }
      setDraftStatus(st);
      setDraftPaymentStatus(pst);
      setDraftNotes(nt);
    } catch {
      setError("Network error while loading orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (active) await loadOrders();
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  async function saveOrder(orderId: string) {
    setSavingId(orderId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: draftStatus[orderId],
          paymentStatus: draftPaymentStatus[orderId],
          adminNotes: draftNotes[orderId] ?? "",
        }),
      });
      if (!res.ok) {
        setError("Could not update order status.");
        return;
      }
      await loadOrders();
    } catch {
      setError("Network error while updating order.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-foreground/10 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-accent uppercase">
              Order Fulfillment
            </span>
            {checkoutStatus ? (
              checkoutStatus.ordering ? (
                <span className="inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-400">
                  Online Checkout: ON
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-400">
                  <span>Online Checkout: OFF (WhatsApp Only)</span>
                  <Link
                    href="/admin/settings?tab=widgets"
                    className="underline hover:text-amber-300"
                  >
                    Turn ON in Settings →
                  </Link>
                </span>
              )
            ) : null}
          </div>
          <h1 className="mt-2 font-display text-2xl text-foreground sm:text-3xl">
            Customer Orders ({orders.length})
          </h1>
          <p className="mt-1 text-sm text-foreground/65">
            Review incoming frame &amp; lens orders, check attached Rx specs,
            and update lab/delivery status.
          </p>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-foreground">
          {error}
        </div>
      ) : null}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-foreground/10 bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {["all", ...STATUS_OPTIONS].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition ${
                statusFilter === st
                  ? "border-accent bg-accent text-white"
                  : "border-foreground/15 bg-background text-foreground/75 hover:border-accent"
              }`}
            >
              {st === "all" ? `All (${orders.length})` : st.replace("_", " ")}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order #, name, phone…"
          className="min-h-10 rounded-lg border border-foreground/15 bg-background px-3.5 text-sm text-foreground lg:w-64"
        />
      </div>

      {loading ? (
        <div className="rounded-xl border border-foreground/10 bg-surface p-10 text-center text-sm text-foreground/65">
          Loading orders…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-foreground/10 bg-surface p-10 text-center text-sm text-foreground/65">
          No customer orders match your filters.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const payMeta =
              PAYMENT_STATUS_META[
                order.paymentStatus ??
                  (order.paymentMethod === "cod" ? "cod" : "pending")
              ];
            const customerWa = tryBuildWhatsAppLink(
              `Assalam-o-Alaikum ${order.customerName} — update regarding your Mehar for Eyes order ${order.orderNumber}:`,
              order.customerPhone,
            );
            return (
              <div
                key={order.id}
                className="rounded-xl border border-foreground/10 bg-surface p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-foreground/10 pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-base font-bold text-foreground">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${payMeta.badgeClass}`}
                      >
                        {payMeta.label}
                      </span>
                      <span className="rounded-full border border-foreground/15 bg-background px-2.5 py-0.5 text-[11px] text-foreground/75">
                        {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                      </span>
                      {!order.customerId ? (
                        <span className="rounded-full border border-foreground/15 bg-background px-2.5 py-0.5 text-[10.5px] font-medium text-foreground/60">
                          Guest
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-foreground/75">
                      <strong>{order.customerName}</strong> ·{" "}
                      {order.customerPhone}
                      {order.customerEmail ? ` · ${order.customerEmail}` : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-foreground/60">
                      {order.shippingAddress
                        ? `${order.shippingAddress}, `
                        : ""}
                      {order.shippingCity} ·{" "}
                      {new Date(order.createdAt).toLocaleString("en-PK")}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-display text-2xl font-bold text-accent">
                      PKR {order.totalPkr.toLocaleString()}
                    </p>
                    {customerWa ? (
                      <a
                        href={customerWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-block text-xs font-medium text-accent hover:underline"
                      >
                        WhatsApp Customer ↗
                      </a>
                    ) : null}
                  </div>
                </div>

                {/* Items */}
                <ul className="divide-y divide-foreground/10">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-2.5">
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-foreground/10 bg-white">
                        <ProductImage
                          src={item.productImage || "/images/products/aviator-gold.jpg"}
                          alt={item.productName}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground">
                          {item.productName} × {item.quantity}
                        </p>
                        <p className="text-xs text-foreground/65">
                          {item.lensPackage} (Frame PKR{" "}
                          {item.framePricePkr.toLocaleString()} + Lens PKR{" "}
                          {item.lensPricePkr.toLocaleString()})
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-foreground">
                        PKR{" "}
                        {(item.unitPricePkr * item.quantity).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.prescriptionSnapshot?.label ? (
                  <div className="rounded-lg border border-accent/25 bg-accent/10 p-3 text-xs text-foreground">
                    <p className="font-semibold text-accent">
                      Attached Prescription: {order.prescriptionSnapshot.label}
                      {order.prescriptionSnapshot.pd
                        ? ` · PD: ${order.prescriptionSnapshot.pd}`
                        : ""}
                    </p>
                    <p className="mt-1 font-mono text-[11px]">
                      OD: SPH {order.prescriptionSnapshot.odSph || "—"} / CYL{" "}
                      {order.prescriptionSnapshot.odCyl || "—"} / AXIS{" "}
                      {order.prescriptionSnapshot.odAxis || "—"} / ADD{" "}
                      {order.prescriptionSnapshot.odAdd || "—"} | OS: SPH{" "}
                      {order.prescriptionSnapshot.osSph || "—"} / CYL{" "}
                      {order.prescriptionSnapshot.osCyl || "—"} / AXIS{" "}
                      {order.prescriptionSnapshot.osAxis || "—"} / ADD{" "}
                      {order.prescriptionSnapshot.osAdd || "—"}
                    </p>
                    {order.prescriptionSnapshot.notes ? (
                      <p className="mt-1 text-[11px] text-foreground/75">
                        Rx Notes: {order.prescriptionSnapshot.notes}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {order.rxImageUrl || order.paymentReceiptUrl ? (
                  <div className="flex flex-wrap gap-3">
                    {order.rxImageUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxImage({
                            url: order.rxImageUrl!,
                            title: `Prescription Slip — ${order.orderNumber}`,
                          })
                        }
                        className="group flex items-center gap-3 rounded-lg border border-accent/30 bg-background p-2 text-left transition hover:border-accent"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={order.rxImageUrl}
                          alt={`Prescription for ${order.orderNumber}`}
                          className="h-14 w-14 rounded-md object-cover border border-foreground/10"
                        />
                        <div className="pr-2">
                          <p className="text-xs font-semibold text-foreground group-hover:text-accent">
                            Prescription Photo
                          </p>
                          <p className="text-[11px] text-foreground/60">
                            Click to inspect full size
                          </p>
                        </div>
                      </button>
                    ) : null}

                    {order.paymentReceiptUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxImage({
                            url: order.paymentReceiptUrl!,
                            title: `Payment Receipt — ${order.orderNumber}`,
                          })
                        }
                        className="group flex items-center gap-3 rounded-lg border border-sky-500/35 bg-background p-2 text-left transition hover:border-sky-400"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={order.paymentReceiptUrl}
                          alt={`Payment receipt for ${order.orderNumber}`}
                          className="h-14 w-14 rounded-md object-cover border border-foreground/10"
                        />
                        <div className="pr-2">
                          <p className="text-xs font-semibold text-foreground group-hover:text-sky-400">
                            Payment Receipt
                          </p>
                          <p className="text-[11px] text-foreground/60">
                            Click to verify transfer
                          </p>
                        </div>
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {order.notes ? (
                  <p className="text-xs text-foreground/75">
                    <strong>Customer Note:</strong> {order.notes}
                  </p>
                ) : null}

                {/* Status, Payment Status & Admin Notes Update Bar */}
                <div className="grid gap-3 rounded-lg border border-foreground/10 bg-background p-3.5 sm:grid-cols-[11rem_11rem_1fr_auto] sm:items-end">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-foreground/60">
                      Order Status
                    </label>
                    <select
                      value={draftStatus[order.id] ?? order.status}
                      onChange={(e) =>
                        setDraftStatus((prev) => ({
                          ...prev,
                          [order.id]: e.target.value as OrderStatus,
                        }))
                      }
                      className="mt-1 block min-h-9 w-full rounded-lg border border-foreground/15 bg-surface px-2.5 text-xs text-foreground"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {ORDER_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-foreground/60">
                      Payment Status
                    </label>
                    <select
                      value={
                        draftPaymentStatus[order.id] ??
                        order.paymentStatus ??
                        (order.paymentMethod === "cod" ? "cod" : "pending")
                      }
                      onChange={(e) =>
                        setDraftPaymentStatus((prev) => ({
                          ...prev,
                          [order.id]: e.target.value as PaymentStatus,
                        }))
                      }
                      className="mt-1 block min-h-9 w-full rounded-lg border border-foreground/15 bg-surface px-2.5 text-xs text-foreground"
                    >
                      {PAYMENT_STATUS_OPTIONS.map((ps) => (
                        <option key={ps} value={ps}>
                          {PAYMENT_STATUS_META[ps].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-foreground/60">
                      Optician Update (Visible to Customer)
                    </label>
                    <input
                      type="text"
                      value={draftNotes[order.id] ?? ""}
                      onChange={(e) =>
                        setDraftNotes((prev) => ({
                          ...prev,
                          [order.id]: e.target.value,
                        }))
                      }
                      placeholder="e.g. Lenses edged, ready for pickup after 4 PM"
                      className="mt-1 block min-h-9 w-full rounded-lg border border-foreground/15 bg-surface px-3 text-xs text-foreground"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingId === order.id}
                    onClick={() => void saveOrder(order.id)}
                    className="min-h-9 rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {savingId === order.id ? "Saving…" : "Save Update"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {lightboxImage ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.title}
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-foreground/10 px-4 py-3">
              <p className="font-mono text-xs font-semibold text-foreground">
                {lightboxImage.title}
              </p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="rounded-lg border border-foreground/20 px-3 py-1 text-xs font-medium text-foreground hover:border-accent"
              >
                Close ✕
              </button>
            </div>
            <div className="flex max-h-[80vh] items-center justify-center overflow-auto bg-black/40 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxImage.url}
                alt={lightboxImage.title}
                className="max-h-[75vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
