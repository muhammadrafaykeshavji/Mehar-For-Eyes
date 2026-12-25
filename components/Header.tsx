import Link from "next/link";
import { Suspense } from "react";
import { BrandMark } from "@/components/BrandLogo";
import { HeaderCustomerActions } from "@/components/HeaderCustomerActions";
import { HeaderNav, HeaderNavFallback } from "@/components/HeaderNav";
import { getSiteSettings } from "@/lib/settings";
import { getShopTelHref, tryBuildWhatsAppLink } from "@/lib/whatsapp";

export async function Header() {
  const settings = await getSiteSettings();
  const whatsappHref = tryBuildWhatsAppLink(
    `Hi ${settings.shopName} — I'd like to ask about frames or send my prescription.`,
    settings.whatsappNumber,
  );
  const telHref = getShopTelHref(
    settings.phoneNumber || settings.whatsappNumber,
  );

  return (
    <header className="sticky top-2 sm:top-3 z-40 mx-auto mt-3 sm:mt-4 w-full max-w-7xl px-3 sm:px-8">
      {/* Main Responsive Header Pill */}
      <div className="flex items-center justify-between gap-2 xl:gap-4 rounded-full border border-foreground/15 bg-background/90 px-3 py-2 sm:px-4 xl:px-6 xl:py-2.5 shadow-[0_12px_32px_rgba(21,24,30,0.08)] backdrop-blur-xl">
        {/* Left Brand Emblem + Title */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className="group flex shrink-0 items-center gap-2 sm:gap-3 focus-visible:outline-none"
          >
            <BrandMark
              variant="adaptive"
              title={settings.shopName}
              className="h-9 w-9 sm:h-10 sm:w-10 xl:h-11 xl:w-11 shrink-0 text-foreground transition-transform duration-300 group-hover:scale-105"
            />
            <div className="shrink-0">
              <span className="block whitespace-nowrap font-display text-[13px] leading-none font-bold tracking-[0.08em] text-foreground uppercase sm:text-base xl:text-lg xl:tracking-[0.12em]">
                {settings.shopName}
              </span>
              <span className="mt-1 flex items-center gap-1.5 whitespace-nowrap font-mono text-[8px] sm:text-[8.5px] xl:text-[9px] font-semibold tracking-[0.18em] xl:tracking-[0.2em] text-accent uppercase">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#5AA2E6]" />
                <span className="xl:hidden">SAPPHIRE RX LAB</span>
                <span className="hidden xl:inline">
                  SAPPHIRE RX LAB · {settings.addressCity.toUpperCase()}
                </span>
              </span>
            </div>
          </Link>
        </div>

        {/* Center Dynamic Pill Navigation (Desktop lg+) */}
        <Suspense
          fallback={
            <HeaderNavFallback
              whatsappHref={whatsappHref}
              telHref={telHref}
              shopName={settings.shopName}
              city={settings.addressCity}
              showLensesTab={settings.showLensesTab}
              showGalleryTab={settings.showGalleryTab}
              showMedicinesTab={settings.showMedicinesTab}
            />
          }
        >
          <HeaderNav
            whatsappHref={whatsappHref}
            telHref={telHref}
            shopName={settings.shopName}
            city={settings.addressCity}
            showLensesTab={settings.showLensesTab}
            showGalleryTab={settings.showGalleryTab}
            showMedicinesTab={settings.showMedicinesTab}
          />
        </Suspense>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <HeaderCustomerActions />
          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Send prescription or inquire via WhatsApp"
              className="group hidden sm:inline-flex items-center gap-1.5 xl:gap-2 whitespace-nowrap rounded-full border border-[#15181E] bg-[#15181E] px-3 py-1.5 xl:px-4 xl:py-2 font-mono text-[10px] xl:text-[11px] font-semibold tracking-[0.1em] xl:tracking-[0.12em] text-[#F4F2EC] uppercase shadow-[0_6px_18px_rgba(21,24,30,0.18)] transition-all hover:-translate-y-0.5 hover:border-[#5AA2E6]"
            >
              <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-[#7EC0FF] shadow-[0_0_8px_#7EC0FF]" />
              <span>Send Rx</span>
            </a>
          ) : null}
        </div>
      </div>

      {/* Mobile & Tablet Quick-Nav Pill Strip (< lg) */}
      <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1 pr-4 scrollbar-none lg:hidden">
        {[
          { href: "/", label: "Home" },
          { href: "/collection", label: "Collection" },
          ...(settings.showLensesTab
            ? [{ href: "/lenses", label: "Lenses" }]
            : []),
          ...(settings.showGalleryTab
            ? [{ href: "/gallery", label: "Gallery" }]
            : []),
          ...(settings.showMedicinesTab
            ? [{ href: "/medicines", label: "Medicines" }]
            : []),
          { href: "/about", label: "About" },
          ...(settings.showCustomerPortal
            ? [{ href: "/account", label: "Account" }]
            : []),
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="shrink-0 rounded-full border border-foreground/15 bg-background/85 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-foreground/80 uppercase shadow-xs backdrop-blur-md transition hover:border-[#5AA2E6] hover:text-foreground"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </header>
  );
}
