import { cacheLife, cacheTag } from "next/cache";
import type { Metadata } from "next";
import Link from "next/link";
import { FadeIn } from "@/components/FadeIn";
import { getSiteSettings } from "@/lib/settings";
import {
  formatDisplayPhone,
  getShopTelHref,
  tryBuildWhatsAppLink,
} from "@/lib/whatsapp";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  if (!settings.showMedicinesTab) {
    return {
      title: "Eye Medicines & Care",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: "Eye Medicines & Care",
    description: `Ophthalmic drops, contact lens solutions, and eye care essentials at ${settings.shopName}.`,
  };
}

const CARE_CATEGORIES = [
  {
    code: "CARE // 01",
    title: "Lubricating Drops & Dry Eye Relief",
    desc: "Preservative-free artificial tears and soothing hydration gels for digital screen fatigue and dry climate comfort.",
  },
  {
    code: "CARE // 02",
    title: "Allergy & Redness Care",
    desc: "Doctor-prescribed antihistamine and soothing ophthalmic drops for seasonal irritation, dust, and eye redness.",
  },
  {
    code: "CARE // 03",
    title: "Contact Lens Solutions & Hygiene",
    desc: "Multi-purpose disinfecting solutions, sterile saline rinses, rewetting drops, and antimicrobial lens cases.",
  },
  {
    code: "CARE // 04",
    title: "Lid Hygiene & Eye Supplements",
    desc: "Gentle eyelid cleansing wipes, warm compress masks, and ophthalmologist-recommended vision support vitamins.",
  },
] as const;

export default async function MedicinesPage() {
  "use cache";
  cacheLife({ revalidate: 60, stale: 60, expire: 3600 });
  cacheTag("settings");

  const settings = await getSiteSettings();
  const whatsappHref = tryBuildWhatsAppLink(
    `Hi ${settings.shopName} — I'd like to check availability for an eye medicine / drops prescription.`,
    settings.whatsappNumber,
  );
  const telHref = getShopTelHref(
    settings.phoneNumber || settings.whatsappNumber,
  );
  const displayPhone = formatDisplayPhone(
    settings.phoneNumber || settings.whatsappNumber,
  );

  if (!settings.showMedicinesTab) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-20 text-center sm:px-6">
        <div className="rounded-3xl border border-foreground/15 bg-surface p-8 sm:p-10">
          <p className="font-mono text-[10.5px] font-semibold tracking-[0.2em] text-accent uppercase">
            Coming Soon
          </p>
          <h1 className="mt-3 font-display text-3xl font-bold text-foreground">
            Eye Medicines &amp; Care
          </h1>
          <p className="mt-3 text-sm text-foreground/70">
            Our eye medicines and ophthalmic care section is currently switched
            off. Contact our desk on WhatsApp or visit in store for eye care
            inquiries.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/collection"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#15181E] px-6 py-2.5 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase transition hover:bg-accent"
            >
              Browse Collection →
            </Link>
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-foreground/20 bg-background px-6 py-2.5 font-mono text-xs font-semibold tracking-wider text-foreground uppercase transition hover:border-accent hover:text-accent"
              >
                WhatsApp Desk ↗
              </a>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <section className="border-b border-foreground/15">
        <FadeIn className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-8 lg:py-16">
          <p className="font-mono text-[10.5px] font-semibold tracking-[0.22em] text-accent uppercase">
            [OPHTHALMIC CARE // EYE MEDICINES]
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            Eye Medicines &amp; Ocular Care
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-foreground/75 sm:text-base">
            Essential eye drops, lens care solutions, and ocular hygiene items
            curated for everyday comfort and prescribed recovery.
          </p>

          {/* Clinical Prescription Notice */}
          <div className="mt-6 max-w-3xl rounded-2xl border border-amber-500/40 bg-amber-500/12 px-5 py-4 text-sm text-foreground">
            <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-amber-800 uppercase">
              Clinical Notice
            </p>
            <p className="mt-1 leading-relaxed text-foreground/85">
              Prescription ophthalmic drops and medicines are dispensed strictly
              against a valid doctor&apos;s prescription. Walk into our studio
              or send a clear photo of your prescription on WhatsApp to confirm
              availability before visiting.
            </p>
          </div>
        </FadeIn>
      </section>

      <section className="bg-[#DCE2EC]/90 backdrop-blur-[2px]">
        <FadeIn className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-8 lg:py-16">
          <ul className="grid gap-5 sm:grid-cols-2">
            {CARE_CATEGORIES.map((cat) => (
              <li
                key={cat.code}
                className="rounded-2xl border border-foreground/15 bg-background/95 p-6 shadow-sm sm:p-7"
              >
                <p className="font-mono text-[10px] font-bold tracking-[0.2em] text-accent uppercase">
                  {cat.code}
                </p>
                <h2 className="mt-2 font-display text-xl font-bold text-foreground sm:text-2xl">
                  {cat.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-foreground/75">
                  {cat.desc}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-10 flex flex-wrap items-center gap-3">
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#5AA2E6] bg-[#15181E] px-6 py-2.5 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase transition hover:bg-[#5AA2E6] hover:text-[#15181E]"
              >
                Check Medicine Availability on WhatsApp ↗
              </a>
            ) : null}
            {telHref ? (
              <a
                href={telHref}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-foreground/20 bg-background px-6 py-2.5 font-mono text-xs font-semibold tracking-wider text-foreground uppercase transition hover:border-accent hover:text-accent"
              >
                {displayPhone
                  ? `Call Optical Desk · ${displayPhone}`
                  : "Call Optical Desk"}
              </a>
            ) : null}
          </div>
        </FadeIn>
      </section>
    </div>
  );
}
