"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type NavMatch =
  | "home"
  | "collection"
  | "lenses"
  | "gallery"
  | "medicines"
  | "about";

type NavItem = {
  num: string;
  href: string;
  label: string;
  match: NavMatch;
  hasDropdown?: boolean;
};

const COLLECTION_LINKS = [
  { href: "/collection", label: "All Frames" },
  { href: "/collection?category=eyeglasses", label: "Eyeglasses (Optical)" },
  { href: "/collection?category=sunglasses", label: "Sunglasses" },
  { href: "/collection?gender=men", label: "Men" },
  { href: "/collection?gender=women", label: "Women" },
  { href: "/collection?gender=kids", label: "Kids" },
] as const;

interface HeaderNavProps {
  whatsappHref?: string | null;
  telHref?: string | null;
  shopName?: string;
  city?: string;
  showLensesTab?: boolean;
  showGalleryTab?: boolean;
  showMedicinesTab?: boolean;
}

function buildNavItems({
  showLensesTab = true,
  showGalleryTab = false,
  showMedicinesTab = false,
}: Pick<
  HeaderNavProps,
  "showLensesTab" | "showGalleryTab" | "showMedicinesTab"
>): NavItem[] {
  const raw: Array<Omit<NavItem, "num">> = [
    { href: "/", label: "Home", match: "home" },
    {
      href: "/collection",
      label: "Collection",
      match: "collection",
      hasDropdown: true,
    },
  ];
  if (showLensesTab) {
    raw.push({ href: "/lenses", label: "Lenses", match: "lenses" });
  }
  if (showGalleryTab) {
    raw.push({ href: "/gallery", label: "Gallery", match: "gallery" });
  }
  if (showMedicinesTab) {
    raw.push({ href: "/medicines", label: "Medicines", match: "medicines" });
  }
  raw.push({ href: "/about", label: "About", match: "about" });

  return raw.map((item, idx) => ({
    ...item,
    num: String(idx + 1).padStart(2, "0"),
  }));
}

function isItemActive(match: NavMatch, pathname: string) {
  if (match === "home") {
    return pathname === "/";
  }
  if (match === "collection") {
    return (
      pathname === "/collection" || pathname.startsWith("/collection/")
    );
  }
  if (match === "lenses") {
    return pathname.startsWith("/lenses");
  }
  if (match === "gallery") {
    return pathname.startsWith("/gallery");
  }
  if (match === "medicines") {
    return pathname.startsWith("/medicines");
  }
  if (match === "about") {
    return pathname.startsWith("/about");
  }
  return false;
}

/** Suspense fallback: same chrome as HeaderNav, no usePathname mismatch. */
export function HeaderNavFallback({
  whatsappHref,
  telHref,
  shopName = "Mehar for Eyes",
  city = "Karachi",
  showLensesTab = true,
  showGalleryTab = false,
  showMedicinesTab = false,
}: HeaderNavProps) {
  return (
    <HeaderNavChrome
      whatsappHref={whatsappHref}
      telHref={telHref}
      shopName={shopName}
      city={city}
      showLensesTab={showLensesTab}
      showGalleryTab={showGalleryTab}
      showMedicinesTab={showMedicinesTab}
      pathname="/"
      disableActive
    />
  );
}

export function HeaderNav({
  whatsappHref,
  telHref,
  shopName = "Mehar for Eyes",
  city = "Karachi",
  showLensesTab = true,
  showGalleryTab = false,
  showMedicinesTab = false,
}: HeaderNavProps) {
  const pathname = usePathname();

  return (
    <HeaderNavChrome
      whatsappHref={whatsappHref}
      telHref={telHref}
      shopName={shopName}
      city={city}
      showLensesTab={showLensesTab}
      showGalleryTab={showGalleryTab}
      showMedicinesTab={showMedicinesTab}
      pathname={pathname}
    />
  );
}

function HeaderNavChrome({
  whatsappHref,
  telHref,
  shopName,
  city,
  showLensesTab = true,
  showGalleryTab = false,
  showMedicinesTab = false,
  pathname,
  disableActive = false,
}: HeaderNavProps & {
  pathname: string;
  disableActive?: boolean;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navItems = buildNavItems({
    showLensesTab,
    showGalleryTab,
    showMedicinesTab,
  });

  useEffect(() => {
    if (mobileMenuOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [mobileMenuOpen]);

  return (
    <>
      {/* 1. Desktop Inline Pill Nav (lg+) */}
      <nav aria-label="Primary Desktop" className="hidden lg:block">
        <ul className="flex items-center gap-1">
          {navItems.map((item) => {
            const active = !disableActive && isItemActive(item.match, pathname);
            return (
              <li
                key={item.href}
                className={item.hasDropdown ? "group/col relative" : undefined}
              >
                <Link
                  href={item.href}
                  className={`group inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 xl:px-3.5 xl:py-2 font-mono text-[10.5px] xl:text-[11px] tracking-[0.08em] xl:tracking-[0.12em] uppercase transition-all ${
                    active
                      ? "border border-[#5AA2E6]/50 bg-[#15181E] font-bold text-[#F4F2EC] shadow-[0_4px_14px_rgba(21,24,30,0.18)]"
                      : "text-foreground/75 hover:bg-surface/80 hover:text-foreground"
                  }`}
                >
                  <span
                    className={`hidden xl:inline text-[9.5px] ${
                      active ? "text-[#7EC0FF]" : "text-accent"
                    }`}
                  >
                    {item.num} /
                  </span>
                  <span>{item.label}</span>
                  {item.hasDropdown ? (
                    <span
                      aria-hidden="true"
                      className={`text-[9px] transition-transform duration-200 group-hover/col:rotate-180 ${
                        active ? "text-[#7EC0FF]" : "text-foreground/50"
                      }`}
                    >
                      ▾
                    </span>
                  ) : null}
                </Link>

                {item.hasDropdown ? (
                  <div className="invisible absolute left-1/2 top-full z-50 w-52 -translate-x-1/2 pt-2 opacity-0 transition-all duration-150 group-hover/col:visible group-hover/col:opacity-100 group-focus-within/col:visible group-focus-within/col:opacity-100">
                    <div className="overflow-hidden rounded-2xl border border-foreground/15 bg-background/95 p-1.5 shadow-[0_18px_40px_rgba(21,24,30,0.16)] backdrop-blur-xl">
                      {COLLECTION_LINKS.map((sub) => (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          className="flex items-center justify-between rounded-xl px-3.5 py-2 font-mono text-[10.5px] font-medium tracking-wider text-foreground/85 uppercase transition-colors hover:bg-[#15181E] hover:text-[#99CEFF]"
                        >
                          <span>{sub.label}</span>
                          <span aria-hidden="true" className="text-[10px]">
                            →
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </nav>

      {/* 2. Mobile / Tablet Hamburger Toggle Button (< lg) */}
      <button
        type="button"
        onClick={() => setMobileMenuOpen((v) => !v)}
        aria-expanded={mobileMenuOpen}
        aria-label={
          mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
        }
        className="flex h-9 w-9 items-center justify-center rounded-full border border-foreground/20 bg-background/90 text-foreground transition hover:border-accent hover:text-accent lg:hidden"
      >
        {mobileMenuOpen ? (
          <span className="font-mono text-base font-bold leading-none">✕</span>
        ) : (
          <div className="flex flex-col items-center justify-center gap-1">
            <span className="h-0.5 w-4 rounded-full bg-foreground" />
            <span className="h-0.5 w-4 rounded-full bg-foreground" />
            <span className="h-0.5 w-4 rounded-full bg-foreground" />
          </div>
        )}
      </button>

      {/* 3. Mobile Slide-Down / Modal Navigation Drawer */}
      {mobileMenuOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          className="fixed inset-0 top-[72px] z-50 flex flex-col bg-[#15181E]/95 p-5 text-[#F4F2EC] backdrop-blur-2xl lg:hidden"
        >
          <div className="flex flex-1 flex-col justify-between overflow-y-auto pb-8">
            <div>
              <p className="border-b border-white/10 pb-3 font-mono text-[10px] font-bold tracking-[0.22em] text-[#82C3FF] uppercase">
                MEHAR OPTIQUE // DIRECTORY
              </p>

              <ul className="mt-4 space-y-2">
                {navItems.map((item) => {
                  const active =
                    !disableActive && isItemActive(item.match, pathname);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center justify-between rounded-2xl px-4 py-3.5 font-display text-lg tracking-wide transition-all ${
                          active
                            ? "border border-[#5AA2E6]/60 bg-[#5AA2E6]/15 font-bold text-[#99CEFF] shadow-sm"
                            : "border border-white/5 bg-white/5 text-[#F4F2EC] hover:bg-white/10"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs font-bold text-[#7EC0FF]">
                            {item.num}
                          </span>
                          <span>{item.label}</span>
                        </div>
                        <span className="font-mono text-xs text-[#82C3FF]">
                          {active ? "● ACTIVE" : "→"}
                        </span>
                      </Link>
                      {item.hasDropdown ? (
                        <div className="mt-2 flex flex-wrap gap-1.5 pl-3">
                          {COLLECTION_LINKS.slice(1).map((sub) => (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              onClick={() => setMobileMenuOpen(false)}
                              className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[10px] tracking-wider text-[#CBD2DC] uppercase transition hover:border-[#5AA2E6] hover:text-[#99CEFF]"
                            >
                              {sub.label.replace(" (Optical)", "")}
                            </Link>
                          ))}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="mt-8 space-y-3 border-t border-white/10 pt-5">
              <p className="font-mono text-[9.5px] tracking-[0.2em] text-[#9FB1C6] uppercase">
                CUSTOMER PORTAL &amp; ASSISTANCE
              </p>

              <Link
                href="/account"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 py-3 font-mono text-xs font-semibold tracking-wider text-[#F4F2EC] uppercase transition hover:bg-white/20"
              >
                <span>Customer Portal / Sign In →</span>
              </Link>

              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 rounded-full border border-[#5AA2E6] bg-[#5AA2E6] py-3 font-mono text-xs font-bold tracking-wider text-[#15181E] uppercase shadow-lg transition hover:bg-[#7EC0FF]"
                >
                  <span className="h-2 w-2 rounded-full bg-[#15181E]" />
                  <span>Send Rx on WhatsApp ↗</span>
                </a>
              ) : null}

              {telHref ? (
                <a
                  href={telHref}
                  className="flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 py-3 font-mono text-xs font-semibold tracking-wider text-[#F4F2EC] uppercase transition hover:bg-white/20"
                >
                  <span>Call {city} Flagship Desk</span>
                </a>
              ) : null}

              <p className="pt-2 text-center font-mono text-[9px] tracking-wider text-[#9FB1C6] uppercase">
                {shopName} · Haute Optique · {city}, Pakistan
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
