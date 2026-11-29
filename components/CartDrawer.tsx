"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useCustomer } from "@/components/CustomerProvider";
import { ProductImage } from "@/components/ProductImage";
import { tryBuildWhatsAppLink } from "@/lib/whatsapp";

export function CartDrawer({
  whatsappNumber,
  shopName,
}: {
  whatsappNumber: string;
  shopName: string;
}) {
  const {
    cart,
    cartCount,
    cartSubtotal,
    cartOpen,
    setCartOpen,
    updateCartQty,
    removeFromCart,
    customer,
  } = useCustomer();

  useEffect(() => {
    if (!cartOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [cartOpen]);

  if (!cartOpen) return null;

  const waLines = cart.map((item, idx) => {
    const unit = item.framePricePkr + item.lensPricePkr;
    const pricePart = unit > 0 ? `PKR ${(unit * item.quantity).toLocaleString()}` : "Price on Inquiry";
    return `${idx + 1}. ${item.productName} (${item.productBrand}) — ${item.lensPackage} x${item.quantity} [${pricePart}]`;
  });
  const waMessage =
    cart.length > 0
      ? `Hi ${shopName} — I'd like to order from my Optical Bag:\n${waLines.join("\n")}\nEstimated Total: PKR ${cartSubtotal.toLocaleString()}`
      : "";
  const whatsappHref = waMessage
    ? tryBuildWhatsAppLink(waMessage, whatsappNumber)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Optical Shopping Bag"
      className="fixed inset-0 z-50 flex justify-end bg-[#15181E]/60 backdrop-blur-xs"
      onClick={() => setCartOpen(false)}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-foreground/15 bg-background text-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-foreground/15 px-5 py-4">
          <div>
            <p className="font-mono text-[10px] font-bold tracking-[0.2em] text-accent uppercase">
              MEHAR ATELIER // BAG
            </p>
            <h2 className="mt-0.5 font-display text-xl font-bold text-foreground">
              Optical Bag ({cartCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close bag"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-foreground/15 font-mono text-sm hover:border-accent hover:text-accent"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <p className="font-display text-xl font-bold text-foreground">
                Your optical bag is empty
              </p>
              <p className="mt-2 max-w-xs text-xs leading-relaxed text-foreground/65">
                Browse frames, choose a lens package, and add them to your bag
                to place an order or track in your portal.
              </p>
              <Link
                href="/collection"
                onClick={() => setCartOpen(false)}
                className="mt-6 inline-flex items-center justify-center rounded-full bg-[#15181E] px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
              >
                Explore Collection →
              </Link>
            </div>
          ) : (
            <ul className="space-y-3.5">
              {cart.map((item) => {
                const unitPrice = item.framePricePkr + item.lensPricePkr;
                return (
                  <li
                    key={item.key}
                    className="flex gap-3.5 rounded-2xl border border-foreground/12 bg-[#DCE2EC]/55 p-3"
                  >
                    <Link
                      href={`/collection/${item.productSlug}`}
                      onClick={() => setCartOpen(false)}
                      className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-foreground/10 bg-white"
                    >
                      <ProductImage
                        src={item.productImage || "/images/products/aviator-gold.jpg"}
                        alt={item.productName}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[9.5px] tracking-wider text-foreground/55 uppercase">
                            {item.productBrand}
                          </p>
                          <Link
                            href={`/collection/${item.productSlug}`}
                            onClick={() => setCartOpen(false)}
                            className="block truncate font-display text-sm font-bold text-foreground hover:text-accent"
                          >
                            {item.productName}
                          </Link>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.key)}
                          aria-label={`Remove ${item.productName}`}
                          className="font-mono text-[10px] text-foreground/45 hover:text-red-600"
                        >
                          Remove
                        </button>
                      </div>

                      <p className="mt-1 truncate font-mono text-[10px] font-semibold text-[#2B6CB0]">
                        {item.lensPackage}
                      </p>

                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-full border border-foreground/15 bg-background">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.key, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            className="px-2.5 py-0.5 font-mono text-xs font-bold hover:text-accent"
                          >
                            −
                          </button>
                          <span className="px-2 font-mono text-xs font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.key, item.quantity + 1)}
                            aria-label="Increase quantity"
                            className="px-2.5 py-0.5 font-mono text-xs font-bold hover:text-accent"
                          >
                            +
                          </button>
                        </div>

                        <span className="font-mono text-xs font-bold text-foreground">
                          {unitPrice > 0
                            ? `PKR ${(unitPrice * item.quantity).toLocaleString()}`
                            : "On Inquiry"}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        {cart.length > 0 ? (
          <div className="border-t border-foreground/15 bg-[#15181E] p-5 text-[#F4F2EC]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] tracking-[0.18em] text-[#82C3FF] uppercase">
                Estimated Subtotal
              </span>
              <span className="font-display text-xl font-bold">
                PKR {cartSubtotal.toLocaleString()}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#CBD2DC]">
              {customer
                ? `Signed in as ${customer.fullName} — attach a saved prescription at checkout.`
                : "Sign in or create a quick account at checkout to track your order & save Rx."}
            </p>

            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/account/checkout"
                onClick={() => setCartOpen(false)}
                className="inline-flex w-full items-center justify-center rounded-full border border-[#5AA2E6] bg-[#5AA2E6] py-3 font-mono text-xs font-bold tracking-[0.12em] text-[#15181E] uppercase transition hover:bg-[#7EC0FF]"
              >
                Proceed to Checkout →
              </Link>

              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center rounded-full border border-white/20 bg-white/10 py-2.5 font-mono text-[11px] font-semibold tracking-wider text-[#F4F2EC] uppercase transition hover:bg-white/20"
                >
                  Order Whole Bag on WhatsApp ↗
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
