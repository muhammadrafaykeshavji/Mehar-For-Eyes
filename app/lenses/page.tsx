import { cacheLife, cacheTag } from "next/cache";
import type { Metadata } from "next";
import Link from "next/link";
import { FadeIn } from "@/components/FadeIn";
import { LensGuideSection } from "@/components/LensGuideSection";
import { getSiteSettings } from "@/lib/settings";
import { tryBuildWhatsAppLink } from "@/lib/whatsapp";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  if (!settings.showLensesTab) {
    return {
      title: "Lenses & Prescription Lab",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: "Lenses & Prescription Lab",
    description: settings.lensGuideSubtitle,
  };
}

export default async function LensesPage() {
  "use cache";
  cacheLife({ revalidate: 60, stale: 60, expire: 3600 });
  cacheTag("settings");

  const settings = await getSiteSettings();
  const whatsappHref = tryBuildWhatsAppLink(
    `Hi ${settings.shopName} — I'd like to send my prescription and ask about lens packages.`,
    settings.whatsappNumber,
  );

  if (!settings.showLensesTab) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-20 text-center sm:px-6">
        <div className="rounded-3xl border border-foreground/15 bg-surface p-8 sm:p-10">
          <p className="font-mono text-[10.5px] font-semibold tracking-[0.2em] text-accent uppercase">
            Section Currently Unavailable
          </p>
          <h1 className="mt-3 font-display text-3xl font-bold text-foreground">
            Lenses &amp; Prescription Lab
          </h1>
          <p className="mt-3 text-sm text-foreground/70">
            This tab is currently turned off in studio settings. You can still
            choose lens options directly on any frame page or message our
            opticians on WhatsApp.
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
                WhatsApp Rx Desk ↗
              </a>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const steps = [
    {
      num: "01",
      title: "Send Rx or Visit Walk-In",
      text: "Drop by our studio for a walk-in eye check or send a clear photo of your doctor's prescription on WhatsApp.",
    },
    {
      num: "02",
      title: "Choose Coating & Thinness",
      text: "Pick Blue-Cut, Photochromic, Progressive, or Ultra-Thin 1.67 / 1.74 lenses matched to your frame and eye power.",
    },
    {
      num: "03",
      title: "In-House Edging & Fit Check",
      text: "Our lab digitally edges, mounts, and checks pupillary alignment before pickup or doorstep delivery.",
    },
  ];

  return (
    <div>
      {/* Editorial Header */}
      <section className="border-b border-foreground/15">
        <FadeIn className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-8 lg:py-16">
          <p className="font-mono text-[10.5px] font-semibold tracking-[0.22em] text-accent uppercase">
            [01 // OPTICAL LENS LAB]
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            {settings.lensGuideHeading}
          </h1>
          <p className="mt-4 max-w-2xl rounded-r-2xl border-l-[3px] border-[#5AA2E6] bg-[#DCE2EC]/85 px-5 py-3.5 text-sm leading-relaxed text-foreground/85 sm:text-base">
            {settings.lensGuideSubtitle}
          </p>
        </FadeIn>
      </section>

      {/* Interactive Lens Options & Pricing (driven by Admin Settings) */}
      <LensGuideSection settings={{ ...settings, showLensGuide: true }} />

      {/* 3-Step Prescription Fitting Guide */}
      <section className="border-t border-foreground/15">
        <FadeIn className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-8 lg:py-20">
          <div className="mb-8 border-b border-foreground/15 pb-5">
            <p className="font-mono text-[10.5px] font-semibold tracking-[0.22em] text-accent uppercase">
              [02 // DISPENSING WORKFLOW]
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              How Prescription Fitting Works
            </h2>
          </div>

          <ol className="grid gap-6 md:grid-cols-3">
            {steps.map((step) => (
              <li
                key={step.num}
                className="rounded-2xl border border-foreground/15 bg-surface p-6 sm:p-7"
              >
                <span className="font-display text-3xl text-accent">
                  {step.num}
                </span>
                <h3 className="mt-3 font-display text-xl font-bold text-foreground">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-foreground/75">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>

          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link
              href="/collection"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#15181E] px-6 py-2.5 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase transition hover:bg-accent"
            >
              Browse Frames →
            </Link>
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#5AA2E6] bg-[#D8ECFF] px-6 py-2.5 font-mono text-xs font-bold tracking-wider text-[#15181E] uppercase transition hover:bg-[#5AA2E6]"
              >
                Send Prescription on WhatsApp ↗
              </a>
            ) : null}
          </div>
        </FadeIn>
      </section>
    </div>
  );
}
