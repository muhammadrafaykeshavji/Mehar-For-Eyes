import { cacheLife, cacheTag } from "next/cache";
import type { Metadata } from "next";
import Link from "next/link";
import { FadeIn } from "@/components/FadeIn";
import { ProductImage } from "@/components/ProductImage";
import { getProducts } from "@/lib/products";
import { getSiteSettings } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  if (!settings.showGalleryTab) {
    return {
      title: "Gallery",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: "Studio Gallery",
    description: `Visual lookbook and frame photography from ${settings.shopName}.`,
  };
}

export default async function GalleryPage() {
  "use cache";
  cacheLife({ revalidate: 60, stale: 60, expire: 3600 });
  cacheTag("settings", "products");

  const [settings, products] = await Promise.all([
    getSiteSettings(),
    getProducts({}),
  ]);

  if (!settings.showGalleryTab) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-20 text-center sm:px-6">
        <div className="rounded-3xl border border-foreground/15 bg-surface p-8 sm:p-10">
          <p className="font-mono text-[10.5px] font-semibold tracking-[0.2em] text-accent uppercase">
            Coming Soon
          </p>
          <h1 className="mt-3 font-display text-3xl font-bold text-foreground">
            Studio Gallery
          </h1>
          <p className="mt-3 text-sm text-foreground/70">
            Our lookbook gallery is currently switched off and being curated.
            Browse the live frame collection in the meantime.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/collection"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#15181E] px-6 py-2.5 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase transition hover:bg-accent"
            >
              Browse Collection →
            </Link>
            <Link
              href="/about"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-foreground/20 bg-background px-6 py-2.5 font-mono text-xs font-semibold tracking-wider text-foreground uppercase transition hover:border-accent hover:text-accent"
            >
              Visit Studio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const editorialItems = settings.heroSlides
    .filter((slide) => slide.imageUrl)
    .map((slide) => ({
      id: `slide-${slide.id}`,
      src: slide.imageUrl,
      title: slide.headerTitle || `${settings.shopName} Lookbook`,
      subtitle: slide.headerBadge || "Studio Editorial",
      href: "/collection",
    }));

  const frameItems = products
    .filter((p) => p.images.length > 0)
    .map((p) => ({
      id: `product-${p.id}`,
      src: p.images[0],
      title: p.name,
      subtitle: [p.brand, p.frameShape, p.color].filter(Boolean).join(" · "),
      href: `/collection/${p.slug}`,
    }));

  const items = [...editorialItems, ...frameItems];

  return (
    <div>
      <section className="border-b border-foreground/15">
        <FadeIn className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-8 lg:py-16">
          <p className="font-mono text-[10.5px] font-semibold tracking-[0.22em] text-accent uppercase">
            [STUDIO LOOKBOOK // VISUAL ARCHIVE]
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            Studio Gallery
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-foreground/75 sm:text-base">
            Curated eyewear photography, seasonal edits, and close-up finishes
            from {settings.shopName}.
          </p>
        </FadeIn>
      </section>

      <section className="bg-[#DCE2EC]/90 backdrop-blur-[2px]">
        <FadeIn className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-8 lg:py-16">
          {items.length === 0 ? (
            <div className="rounded-3xl border border-foreground/15 bg-background p-10 text-center">
              <p className="font-display text-xl text-foreground">
                No gallery images uploaded yet
              </p>
              <p className="mt-2 text-sm text-foreground/65">
                Add frames or hero lookbook slides in the Admin Portal to
                populate this gallery automatically.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="group relative block overflow-hidden rounded-2xl border border-foreground/15 bg-background shadow-sm transition hover:-translate-y-1 hover:border-[#5AA2E6] hover:shadow-xl"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-white">
                      <ProductImage
                        src={item.src}
                        alt={item.title}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    </div>
                    <div className="border-t border-foreground/10 p-4">
                      <p className="truncate font-display text-lg font-bold text-foreground group-hover:text-accent">
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] tracking-wider text-foreground/60 uppercase">
                        {item.subtitle}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/collection"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#15181E] px-6 py-2.5 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase transition hover:bg-accent"
            >
              Explore Full Collection →
            </Link>
            <Link
              href="/about#visit"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-foreground/20 bg-background px-6 py-2.5 font-mono text-xs font-semibold tracking-wider text-foreground uppercase transition hover:border-accent hover:text-accent"
            >
              Visit Studio
            </Link>
          </div>
        </FadeIn>
      </section>
    </div>
  );
}
