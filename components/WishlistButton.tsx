"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useCustomer } from "@/components/CustomerProvider";

export function WishlistButton({
  productId,
  variant = "icon",
}: {
  productId: string;
  variant?: "icon" | "pill";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { features, wishlistIds, toggleWishlist } = useCustomer();
  const [busy, setBusy] = useState(false);

  if (!features.showCustomerPortal) {
    return null;
  }

  const saved = wishlistIds.has(productId);

  async function handleClick(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      const result = await toggleWishlist(productId);
      if (result === "unauthenticated") {
        router.push(`/account/login?next=${encodeURIComponent(pathname || "/collection")}`);
      }
    } finally {
      setBusy(false);
    }
  }

  if (variant === "pill") {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={handleClick}
        aria-pressed={saved}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-[10.5px] font-bold tracking-wider uppercase transition disabled:opacity-60 ${
          saved
            ? "border-rose-400 bg-rose-500/15 text-rose-700"
            : "border-foreground/15 bg-background text-foreground/75 hover:border-rose-400 hover:text-rose-600"
        }`}
      >
        <span aria-hidden="true">{saved ? "♥" : "♡"}</span>
        <span>{saved ? "Saved" : "Save Frame"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleClick}
      aria-pressed={saved}
      aria-label={saved ? "Remove frame from wishlist" : "Save frame to wishlist"}
      className={`flex h-8 w-8 items-center justify-center rounded-full border text-sm backdrop-blur-md transition disabled:opacity-60 ${
        saved
          ? "border-rose-400 bg-rose-500 text-white shadow-sm"
          : "border-foreground/15 bg-background/90 text-foreground/75 hover:border-rose-400 hover:text-rose-600"
      }`}
    >
      {saved ? "♥" : "♡"}
    </button>
  );
}
