import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { BrandMark } from "@/components/BrandLogo";
import { getSiteSettings } from "@/lib/settings";
import {
  formatDisplayPhone,
  getShopTelHref,
  tryBuildWhatsAppLink,
} from "@/lib/whatsapp";

export async function Footer() {
  "use cache";
  cacheLife({ revalidate: 3600, stale: 3600, expire: 86400 });
  cacheTag("settings");

  const settings = await getSiteSettings();
  const currentYear = new Date().getFullYear();
  const telHref = getShopTelHref(
    settings.phoneNumber || settings.whatsappNumber,
  );
  const displayPhone = formatDisplayPhone(
    settings.phoneNumber || settings.whatsappNumber,
  );
  const whatsappHref = tryBuildWhatsAppLink(
    `Hi ${settings.shopName} — I'd like to ask about frames or send my prescription.`,
    settings.whatsappNumber,
  );
  const fullAddress = [
    settings.addressStreet,
    settings.addressCity,
    settings.addressRegion,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <footer className="relative z-10 mt-auto border-t border-[#5AA2E6]/30 bg-[#15181E] text-[#F4F2EC]">
      <div className="mx-auto w-full max-w-7xl px-4 pt-14 pb-24 sm:px-8 lg:pt-20">
        <div className="grid gap-10 border-b border-white/12 pb-12 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-3.5">
              <BrandMark
                variant="dark"
                title={settings.shopName}
                className="h-11 w-11 shrink-0"
              />
              <div>
                <p className="font-display text-2xl font-bold tracking-[0.12em] text-[#F4F2EC] uppercase sm:text-3xl">
                  {settings.shopName}
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-[9.5px] font-semibold tracking-[0.22em] text-[#82C3FF] uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#7EC0FF]" />
                  <span>
                    SAPPHIRE RX LAB · {settings.addressCity.toUpperCase()} FLAGSHIP
                  </span>
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#CBD2DC]">
              {settings.tagline}
            </p>
          </div>

          <div className="lg:col-span-4">
            <p className="font-mono text-[10px] font-semibold tracking-[0.2em] text-[#82C3FF] uppercase">
              STUDIO LOCATION &amp; HOURS
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#F4F2EC]/90">
              {fullAddress}
            </p>
            <p className="mt-2 font-mono text-xs text-[#9FB1C6]">
              {settings.openingHours}
            </p>
            {(telHref && displayPhone) || whatsappHref ? (
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-xs">
                {telHref && displayPhone ? (
                  <a
                    href={telHref}
                    className="text-[#82C3FF] transition-colors hover:text-white"
                  >
                    {displayPhone}
                  </a>
                ) : null}
                {whatsappHref ? (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#CBD2DC] transition-colors hover:text-[#82C3FF]"
                  >
                    WhatsApp Desk ↗
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-3">
            <p className="font-mono text-[10px] font-semibold tracking-[0.2em] text-[#82C3FF] uppercase">
              DIRECTORY
            </p>
            <ul className="mt-3 space-y-2.5 font-mono text-xs tracking-wider text-[#CBD2DC] uppercase">
              <li>
                <Link
                  href="/collection"
                  className="transition-colors hover:text-[#82C3FF]"
                >
                  01 // Full Frame Archive
                </Link>
              </li>
              <li>
                <Link
                  href="/collection?category=eyeglasses"
                  className="transition-colors hover:text-[#82C3FF]"
                >
                  02 // Prescription Optical
                </Link>
              </li>
              <li>
                <Link
                  href="/collection?category=sunglasses"
                  className="transition-colors hover:text-[#82C3FF]"
                >
                  03 // Polarized Sun
                </Link>
              </li>
              <li>
                <Link
                  href="/about"
                  className="transition-colors hover:text-[#82C3FF]"
                >
                  04 // About the Atelier
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 font-mono text-[10px] tracking-[0.18em] text-[#9FB1C6] uppercase">
          <span>
            © {currentYear} {settings.shopName}. ALL RIGHTS RESERVED.
          </span>
          <span>PRECISION OPTICS · HAND-FITTED IN {settings.addressCity.toUpperCase()}</span>
        </div>
      </div>
    </footer>
  );
}
