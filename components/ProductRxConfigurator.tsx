"use client";

import { useState } from "react";
import { useCustomer } from "@/components/CustomerProvider";
import { isLowStock } from "@/lib/product-order";
import { defaultLensOptions, type LensOption } from "@/lib/settings-types";
import { tryBuildWhatsAppLink } from "@/lib/whatsapp";

interface ProductRxConfiguratorProps {
  productId: string;
  productSlug: string;
  productImage: string;
  productName: string;
  brand: string;
  basePrice: number | null;
  inStock: boolean;
  stockQuantity?: number | null;
  whatsappNumber: string;
  shopName: string;
  lensOptions?: LensOption[];
}

type SelectablePackage = {
  id: string;
  title: string;
  badge: string;
  desc: string;
  addonPrice: number | null;
  priceLabel: string;
};

function parseLensAddonPrice(priceHint: string): number | null {
  const normalized = priceHint.trim();
  if (!normalized) return null;
  if (/\b(included|free)\b/i.test(normalized)) {
    return 0;
  }
  const match = normalized.replace(/,/g, "").match(/(\d+)/);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function ProductRxConfigurator({
  productId,
  productSlug,
  productImage,
  productName,
  brand,
  basePrice,
  inStock,
  stockQuantity = null,
  whatsappNumber,
  shopName,
  lensOptions,
}: ProductRxConfiguratorProps) {
  const { features, addToCart } = useCustomer();
  const lowStock = isLowStock({ inStock, stockQuantity });
  const onlineOrderingEnabled =
    features.showCustomerPortal && features.showOnlineOrdering;
  const sourceOptions =
    lensOptions && lensOptions.length > 0 ? lensOptions : defaultLensOptions;

  const packages: SelectablePackage[] = [
    {
      id: "frame_only",
      title: "Frame Only (Demo Lenses)",
      badge: "Base Chassis",
      desc: "Shipped with factory demo lenses or ready for your local optician.",
      addonPrice: 0,
      priceLabel: "Included",
    },
    ...sourceOptions.map((opt, idx) => {
      const addonPrice = parseLensAddonPrice(opt.priceHint);
      const priceLabel =
        addonPrice === 0
          ? "Included"
          : addonPrice !== null
            ? `+Rs ${addonPrice.toLocaleString()}`
            : opt.priceHint.trim() || "Quote on WhatsApp";
      return {
        id: `lens-${idx}`,
        title: opt.title,
        badge: opt.badge,
        desc: opt.description,
        addonPrice,
        priceLabel,
      };
    }),
  ];

  const [selectedId, setSelectedId] = useState<string>(() =>
    sourceOptions.length > 0 ? "lens-0" : "frame_only",
  );

  const activePkg =
    packages.find((p) => p.id === selectedId) ?? packages[0];
  const totalPrice =
    basePrice !== null && activePkg.addonPrice !== null
      ? basePrice + activePkg.addonPrice
      : null;

  const message =
    totalPrice !== null
      ? `Hi ${shopName} — I'd like to order *${productName}* (${brand}) with *${activePkg.title}* (Estimated Total: PKR ${totalPrice.toLocaleString()}).`
      : basePrice !== null
        ? `Hi ${shopName} — I'd like to order *${productName}* (${brand}) (Frame PKR ${basePrice.toLocaleString()}) with *${activePkg.title}* (${activePkg.priceLabel}).`
        : `Hi ${shopName} — I'd like to inquire about *${productName}* (${brand}) with *${activePkg.title}*.`;

  const whatsappHref = tryBuildWhatsAppLink(message, whatsappNumber);

  return (
    <div className="mt-6 rounded-2xl border border-foreground/15 bg-[#DCE2EC]/95 p-3.5 sm:p-5 shadow-sm backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-foreground/12 pb-3">
        <div>
          <p className="font-mono text-[9.5px] sm:text-[10px] font-bold tracking-[0.16em] text-[#2B6CB0] uppercase">
            CUSTOMIZE LENS &amp; RX PACKAGE
          </p>
          <p className="mt-0.5 text-xs text-foreground/70">
            Select optical lens grade to calculate total fitted price:
          </p>
        </div>
        <span className="rounded-full bg-[#15181E] px-2.5 py-1 font-mono text-[9px] sm:text-[10px] font-bold text-[#99CEFF]">
          IN-HOUSE LAB
        </span>
      </div>

      <div className="mt-3.5 space-y-2">
        {packages.map((pkg) => {
          const active = pkg.id === activePkg.id;
          return (
            <button
              key={pkg.id}
              type="button"
              onClick={() => setSelectedId(pkg.id)}
              className={`flex w-full items-start justify-between gap-2.5 sm:gap-3 rounded-xl border p-2.5 sm:p-3 text-left transition-all ${
                active
                  ? "border-[#2B6CB0] bg-background shadow-sm ring-1 ring-[#2B6CB0]"
                  : "border-foreground/12 bg-background/60 hover:bg-background"
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="font-display text-xs sm:text-sm font-bold text-foreground">
                    {pkg.title}
                  </span>
                  {pkg.badge ? (
                    <span className="rounded-full bg-[#D8ECFF] px-2 py-0.5 font-mono text-[8.5px] sm:text-[9px] font-bold text-[#2B6CB0] uppercase">
                      {pkg.badge}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[11px] sm:text-[11.5px] text-foreground/65 leading-snug">
                  {pkg.desc}
                </p>
              </div>
              <span className="shrink-0 font-mono text-xs font-bold text-[#15181E]">
                {pkg.priceLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Total Price Summary & WhatsApp Order CTA */}
      {lowStock ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/12 px-3.5 py-2.5 text-xs font-medium text-amber-800">
          <span aria-hidden="true">▲</span>
          <span>
            Low stock — only {stockQuantity}{" "}
            {stockQuantity === 1 ? "piece" : "pieces"} left.
          </span>
        </div>
      ) : null}

      <div
        data-pdp-cta
        className="mt-4 sm:mt-5 flex scroll-mb-28 flex-col justify-between gap-3.5 sm:gap-4 rounded-xl bg-[#15181E] p-3.5 sm:p-4 text-[#F4F2EC] sm:flex-row sm:items-center"
      >
        <div>
          <p className="font-mono text-[9px] sm:text-[9.5px] tracking-[0.18em] text-[#82C3FF] uppercase">
            ESTIMATED FITTED TOTAL
          </p>
          <p className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-[#F4F2EC]">
            {totalPrice !== null
              ? `PKR ${totalPrice.toLocaleString()}`
              : basePrice !== null
                ? `PKR ${basePrice.toLocaleString()} + Lens`
                : "Price on Inquiry"}
          </p>
          <p className="font-mono text-[9.5px] sm:text-[10px] text-[#CBD2DC]">
            {basePrice !== null && activePkg.addonPrice !== null
              ? `Frame Rs ${basePrice.toLocaleString()} + Lens Rs ${activePkg.addonPrice.toLocaleString()}`
              : basePrice !== null
                ? `Frame Rs ${basePrice.toLocaleString()} (${activePkg.priceLabel})`
                : activePkg.title}
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          {onlineOrderingEnabled ? (
            <button
              type="button"
              disabled={!inStock}
              onClick={() =>
                addToCart({
                  productId,
                  productSlug,
                  productName,
                  productBrand: brand,
                  productImage,
                  lensPackage: activePkg.title,
                  framePricePkr: basePrice ?? 0,
                  lensPricePkr: activePkg.addonPrice ?? 0,
                })
              }
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-[#5AA2E6] bg-[#5AA2E6] px-5 py-2.5 sm:py-3 font-mono text-xs font-bold tracking-[0.12em] text-[#15181E] uppercase shadow-[0_8px_20px_rgba(90,162,230,0.35)] transition hover:bg-[#7EC0FF] disabled:cursor-not-allowed disabled:border-white/20 disabled:bg-white/10 disabled:text-white/50 disabled:shadow-none"
            >
              <span>{inStock ? "Add to Bag" : "Out of Stock"}</span>
              {inStock ? <span>+</span> : null}
            </button>
          ) : null}

          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className={
                onlineOrderingEnabled
                  ? "inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 sm:px-5 py-2.5 sm:py-3 font-mono text-[11px] font-bold tracking-[0.1em] text-[#F4F2EC] uppercase transition hover:bg-white/20"
                  : "inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-[#5AA2E6] bg-[#5AA2E6] px-5 py-2.5 sm:py-3 font-mono text-xs font-bold tracking-[0.12em] text-[#15181E] uppercase shadow-[0_8px_20px_rgba(90,162,230,0.35)] transition hover:bg-[#7EC0FF]"
              }
            >
              <span>
                {onlineOrderingEnabled
                  ? inStock
                    ? "WhatsApp"
                    : "Inquire"
                  : inStock
                    ? "Order on WhatsApp"
                    : "Inquire on WhatsApp"}
              </span>
              <span>↗</span>
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
