"use client";

import Link from "next/link";
import { useState } from "react";
import { ProductImage } from "@/components/ProductImage";
import {
  customerFetch,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  type Order,
} from "@/lib/customer-types";

const STEPS = ["Pending", "Confirmed", "In Lab", "Ready", "Delivered"] as const;

export function OrdersTab({
  orders,
  onReload,
}: {
  orders: Order[];
  onReload: () => Promise<void>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  async function cancelOrder(id: string) {
    setBusyId(id);
    try {
      await customerFetch(`/api/customer/orders/${id}/cancel`, {
        method: "POST",
      });
      await onReload();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-foreground">
          Optical Orders &amp; Lab Tracking
        </h2>
        <p className="text-xs text-foreground/65">
          Track frame &amp; lens preparation progress from confirmation to
          delivery.
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-foreground/20 p-10 text-center">
          <p className="font-display text-lg font-bold text-foreground">
            You haven&apos;t placed any online orders yet
          </p>
          <p className="mt-1 text-xs text-foreground/65">
            Add frames from our archive to your optical bag to place an order
            here.
          </p>
          <Link
            href="/collection"
            className="mt-5 inline-flex items-center justify-center rounded-full bg-[#15181E] px-5 py-2.5 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
          >
            Browse Collection →
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-foreground/15 bg-surface p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-foreground/10 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-sm font-bold text-foreground">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                          PAYMENT_STATUS_META[
                            order.paymentStatus ??
                              (order.paymentMethod === "cod" ? "cod" : "pending")
                          ].badgeClass
                        }`}
                      >
                        {
                          PAYMENT_STATUS_META[
                            order.paymentStatus ??
                              (order.paymentMethod === "cod" ? "cod" : "pending")
                          ].label
                        }
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-foreground/60">
                      {new Date(order.createdAt).toLocaleDateString("en-PK", {
                        dateStyle: "medium",
                      })}{" "}
                      · {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-mono text-[10px] text-foreground/55 uppercase">
                      Total
                    </p>
                    <p className="font-display text-xl font-bold text-foreground">
                      PKR {order.totalPkr.toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Progress Steps */}
                {meta.stepIndex >= 0 ? (
                  <div className="mt-4 grid grid-cols-5 gap-1.5">
                    {STEPS.map((step, idx) => {
                      const reached = idx <= meta.stepIndex;
                      return (
                        <div key={step} className="text-center">
                          <div
                            className={`h-1.5 rounded-full ${
                              reached ? "bg-[#5AA2E6]" : "bg-foreground/12"
                            }`}
                          />
                          <p
                            className={`mt-1 font-mono text-[9px] uppercase ${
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

                {/* Items */}
                <ul className="mt-4 divide-y divide-foreground/10">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-3">
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-foreground/10 bg-white">
                        <ProductImage
                          src={item.productImage || "/images/products/aviator-gold.jpg"}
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
                      <span className="font-mono text-xs font-bold text-foreground">
                        PKR{" "}
                        {(item.unitPricePkr * item.quantity).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.prescriptionSnapshot?.label ? (
                  <div className="mt-3 rounded-xl bg-[#D8ECFF]/50 px-3.5 py-2 font-mono text-[11px] text-[#15181E]">
                    Attached Rx: <strong>{order.prescriptionSnapshot.label}</strong>{" "}
                    (OD {order.prescriptionSnapshot.odSph || "—"} / OS{" "}
                    {order.prescriptionSnapshot.osSph || "—"})
                  </div>
                ) : null}

                {order.adminNotes ? (
                  <div className="mt-3 rounded-xl border border-[#5AA2E6]/35 bg-background px-3.5 py-2.5 text-xs">
                    <span className="font-mono text-[10px] font-bold text-[#2B6CB0] uppercase">
                      Optician Update:{" "}
                    </span>
                    {order.adminNotes}
                  </div>
                ) : null}

                {order.rxImageUrl || order.paymentReceiptUrl ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {order.rxImageUrl ? (
                      <a
                        href={order.rxImageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] font-semibold text-emerald-700 hover:underline"
                      >
                        View Uploaded Rx ↗
                      </a>
                    ) : null}
                    {order.paymentReceiptUrl ? (
                      <a
                        href={order.paymentReceiptUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full border border-sky-500/35 bg-sky-500/10 px-3 py-1 font-mono text-[10px] font-semibold text-sky-700 hover:underline"
                      >
                        View Payment Receipt ↗
                      </a>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
                  <Link
                    href={`/track?order=${encodeURIComponent(order.orderNumber)}`}
                    className="font-mono text-[10.5px] font-semibold text-accent uppercase hover:underline"
                  >
                    Shareable Track Link →
                  </Link>
                  {order.status === "pending" ? (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => cancelOrder(order.id)}
                      className="rounded-full border border-red-500/35 px-4 py-1.5 font-mono text-[10.5px] font-semibold text-red-600 uppercase hover:bg-red-500/10 disabled:opacity-50"
                    >
                      {busyId === order.id ? "Cancelling…" : "Cancel Order"}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
