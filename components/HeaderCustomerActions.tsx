"use client";

import Link from "next/link";
import { useCustomer } from "@/components/CustomerProvider";

export function HeaderCustomerActions() {
  const { features, customer, authLoading, cartCount, setCartOpen } =
    useCustomer();

  if (!features.showOnlineOrdering && !features.showCustomerPortal) {
    return null;
  }

  const initials = customer?.fullName
    ? customer.fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? "")
        .join("")
    : "";

  const firstName = customer?.fullName
    ? customer.fullName.trim().split(/\s+/)[0]
    : "Portal";

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {/* Bag Drawer Trigger */}
      {features.showOnlineOrdering ? (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          aria-label={`Open optical bag (${cartCount} items)`}
          className="relative inline-flex h-8 sm:h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-foreground/15 bg-surface/80 px-2.5 xl:px-3.5 font-mono text-[10px] xl:text-[11px] font-semibold tracking-wider text-foreground uppercase transition hover:border-[#5AA2E6]"
        >
          <span aria-hidden="true">🛍</span>
          <span className="hidden sm:inline">Bag</span>
          {cartCount > 0 ? (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#5AA2E6] px-1 font-mono text-[9.5px] font-bold text-[#15181E]">
              {cartCount}
            </span>
          ) : null}
        </button>
      ) : null}

      {/* Customer Account / Sign In Link */}
      {features.showCustomerPortal ? (
        authLoading ? (
          <span className="inline-flex h-8 sm:h-9 w-16 animate-pulse rounded-full bg-foreground/10" />
        ) : customer ? (
          <Link
            href="/account"
            aria-label="Open customer portal"
            className="inline-flex h-8 sm:h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#5AA2E6]/50 bg-[#D8ECFF]/70 px-2.5 xl:px-3.5 font-mono text-[10px] xl:text-[11px] font-bold tracking-wider text-[#15181E] uppercase transition hover:border-[#2B6CB0] hover:bg-[#D8ECFF]"
          >
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#15181E] text-[9px] font-bold text-[#99CEFF]">
              {initials || "ME"}
            </span>
            <span className="hidden sm:inline max-w-[72px] xl:max-w-[96px] truncate">
              {firstName}
            </span>
          </Link>
        ) : (
          <Link
            href="/account/login"
            aria-label="Sign in to customer portal"
            className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-full border border-foreground/15 bg-background px-2 sm:px-3.5 font-mono text-[10px] sm:text-[11px] font-semibold tracking-wider text-foreground uppercase transition hover:border-[#5AA2E6] hover:text-accent"
          >
            <span className="min-[400px]:hidden">In</span>
            <span className="hidden min-[400px]:inline">Sign In</span>
          </Link>
        )
      ) : null}
    </div>
  );
}
