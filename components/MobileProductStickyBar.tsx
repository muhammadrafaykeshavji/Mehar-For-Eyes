"use client";

import { useEffect, useState } from "react";
import { ProductWhatsAppButton } from "@/components/ProductWhatsAppButton";

type MobileProductStickyBarProps = {
  href: string | null;
  label: string;
};

/**
 * Mobile-only sticky WhatsApp bar. Hides while the in-page PDP CTA
 * (`[data-pdp-cta]`) is on screen so Add to Bag / WhatsApp aren't covered.
 */
export function MobileProductStickyBar({
  href,
  label,
}: MobileProductStickyBarProps) {
  const [ctaVisible, setCtaVisible] = useState(false);

  useEffect(() => {
    const target = document.querySelector("[data-pdp-cta]");
    if (!target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setCtaVisible(entry.isIntersecting && entry.intersectionRatio >= 0.35);
      },
      {
        // Ignore the bottom sticky zone (~5.5rem) so "barely peeking" CTA
        // under the bar does not count as visible.
        root: null,
        rootMargin: "0px 0px -88px 0px",
        threshold: [0, 0.35, 0.6, 1],
      },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  if (ctaVisible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-foreground/15 bg-background/95 px-4 py-3 backdrop-blur-md lg:hidden">
      <div className="mx-auto w-full max-w-6xl">
        <ProductWhatsAppButton href={href} label={label} />
      </div>
    </div>
  );
}
