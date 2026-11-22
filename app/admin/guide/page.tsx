"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

interface GuideAction {
  label: string;
  href: string;
}

interface GuideField {
  name: string;
  desc: string;
}

interface GuideSection {
  id: string;
  num: string;
  title: string;
  badge: string;
  summary: string;
  keywords: string[];
  steps: string[];
  fields?: GuideField[];
  tips: string[];
  actions: GuideAction[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "getting-started",
    num: "01",
    title: "Getting Started & Daily Basics",
    badge: "Basics",
    summary:
      "How to sign in, move around Studio OS, preview live storefront pages, and keep your session secure.",
    keywords: [
      "login",
      "sign in",
      "password",
      "theme",
      "light",
      "dark",
      "logout",
      "sign out",
      "storefront",
    ],
    steps: [
      "Open /admin/login and sign in with your admin email and password.",
      "Use the left sidebar (top bar on phones) to switch between Inventory & Catalog, Add New Frame, Theme & Studio Customizer, and this Admin Guide.",
      "Switch between Dark Slate and Light Mode anytime using the Admin Appearance toggle in the bottom of the sidebar — this only changes your admin view, not the customer site.",
      "Click the Live Customer Store links in the sidebar to inspect Home, Frame Catalog, or Optical Lab & About in a new tab right after saving changes.",
      "Always click Sign out of Admin if you log in from a shared computer or phone.",
    ],
    tips: [
      "Storefront edits go live right after saving. If a page still shows old text in your browser, do one quick page reload.",
      "Wait 1–2 seconds for the blue 'Saved' confirmation message before closing or navigating away from Settings.",
    ],
    actions: [
      { label: "Open Inventory →", href: "/admin" },
      { label: "Open Storefront Customizer →", href: "/admin/settings" },
    ],
  },
  {
    id: "products",
    num: "02",
    title: "Products: Add, Edit, Stock, Featured & Delete",
    badge: "Catalog",
    summary:
      "Everything in your frame catalog is managed cleanly without code — including instant stock toggles and homepage Featured slots.",
    keywords: [
      "product",
      "frame",
      "add",
      "edit",
      "stock",
      "featured",
      "delete",
      "price",
      "pkr",
      "sort",
      "sunglasses",
      "eyeglasses",
    ],
    steps: [
      "Click Add New Frame (or + Add Frame on the Inventory page) to create a product.",
      "Fill in the frame details and click Save Frame. Right after saving, you can upload photos on the same page or edit screen.",
      "On Inventory & Catalog (/admin), use the search bar and status filters (All, In Stock, Out of Stock, Featured) to locate any frame quickly.",
      "Click the In Stock / Out of Stock or Featured pill right in the table row for instant 1-click updates without opening the full edit form.",
      "Click Edit on any row to change prices, text, specs, or photos, or click Delete (with confirmation) to permanently remove a discontinued frame.",
    ],
    fields: [
      {
        name: "Name & Brand",
        desc: "Displayed on product cards, search results, AI stylist cards, and WhatsApp order messages.",
      },
      {
        name: "Category, Gender & Frame Shape",
        desc: "Drives the filters on /collection and matches frames inside the homepage Face Shape Finder and AI Chatbot.",
      },
      {
        name: "Price (PKR)",
        desc: "Enter numbers only (e.g., 5500). Leave blank if you prefer showing 'Price on Inquiry' / 'Inquire'.",
      },
      {
        name: "Featured Toggle",
        desc: "Marks the frame for the homepage 'Curated Studio Edit' section (displays up to the top 4 featured frames) and Quick Preview inset.",
      },
      {
        name: "Sort Order",
        desc: "Lower numbers (e.g., 1, 2, 3) appear first across the homepage Featured row and Collection grid.",
      },
    ],
    tips: [
      "Keep at least 4 frames marked Featured with real prices so the homepage Hero Quick Preview and Curated Edit look full.",
      "Never put 'Rs' or commas in the numeric Price box — the website formats 'PKR 5,500' automatically.",
    ],
    actions: [
      { label: "Manage Inventory →", href: "/admin" },
      { label: "Add New Frame →", href: "/admin/products/new" },
    ],
  },
  {
    id: "photos",
    num: "03",
    title: "Product Photos & Hover Views",
    badge: "Media",
    summary:
      "How to upload studio frame photos, control which angle appears first, and set up hover alternate angles.",
    keywords: [
      "photo",
      "image",
      "picture",
      "upload",
      "webp",
      "hover",
      "thumbnail",
      "reorder",
      "5mb",
    ],
    steps: [
      "Open a product via Edit Product (or save a new product first to unlock the Photo Uploader).",
      "Select or drop up to 8 images per frame (JPEG, PNG, or WebP, max 5 MB per photo). Photos are automatically optimized to WebP.",
      "Photo #1 becomes the main card thumbnail everywhere on the storefront.",
      "Photo #2 automatically becomes the hover preview angle on the Collection page when shoppers hover over a frame.",
      "Use the reorder arrows / controls on the photo list to change photo sequence, or click Delete on any photo to remove it.",
    ],
    tips: [
      "Landscape or 4:3 framing with bright neutral lighting fills product cards best without clipping temples.",
      "If an upload fails because of size, crop or export the photo under 5 MB before uploading.",
    ],
    actions: [{ label: "Go to Product List →", href: "/admin" }],
  },
  {
    id: "hero-carousel",
    num: "04",
    title: "Hero Lookbook Carousel & Click-to-Place Pins",
    badge: "Hero",
    summary:
      "Manage the rotating Hero campaign slides on the homepage and click directly on photos to place interactive anatomy hotspots.",
    keywords: [
      "hero",
      "carousel",
      "slide",
      "pin",
      "pins",
      "hotspot",
      "anatomy",
      "banner",
      "lookbook",
    ],
    steps: [
      "Go to Theme & Studio Customizer → Tab 2: Hero Photo & Widgets.",
      "Scroll to the Hero Campaign Carousel editor to view Slide 1, Slide 2, and add new slides with '+ Add Slide'.",
      "Upload a campaign photo per slide (landscape or portrait editorial shot works well) and customize its Header Title (e.g., LOOKBOOK ARCHIVE // SERIES 04) and Badge (e.g., SAPPHIRE AR).",
      "Toggle Interactive Anatomy Pins ON/OFF per slide. When ON, choose a pin slot (Pin 01, 02, 03) and click directly on the frame in the preview image to place its dot.",
      "Edit each pin's Short Tab, Heading Label, Loupe Reticle Tag, and Detail note, then click Save Changes at the bottom.",
    ],
    tips: [
      "With 2 or more slides, the storefront Hero automatically cycles every 6 seconds and pauses when a visitor hovers or touches it.",
      "Keep pin Short Tabs brief (1–2 words like 'Bridge', 'Lens', 'Temple') so mobile anatomy bars never wrap awkwardly.",
    ],
    actions: [
      {
        label: "Open Hero Carousel Editor →",
        href: "/admin/settings?tab=widgets",
      },
    ],
  },
  {
    id: "contact-map",
    num: "05",
    title: "Shop Address, Opening Hours, WhatsApp & Map",
    badge: "Contact",
    summary:
      "Change your WhatsApp desk number, shop street/city, opening hours, or Google Maps pin — updates apply site-wide.",
    keywords: [
      "whatsapp",
      "phone",
      "call",
      "address",
      "city",
      "karachi",
      "hours",
      "timing",
      "map",
      "google maps",
      "iframe",
      "location",
    ],
    steps: [
      "Open Theme & Studio Customizer → Tab 3: Shop & WhatsApp.",
      "Enter WhatsApp Number using Pakistan digits with country code (e.g., 923213763432 — no '+' sign or spaces needed, though '0321...' also auto-formats).",
      "Enter Call Phone Number (can match WhatsApp or be your landline), Opening Hours, Street Address, City, and Province / Region.",
      "Updating City automatically updates city references in the Header, Footer, About page, Lens Lab badge, and AI Chatbot.",
      "For the interactive map: in Google Maps click Share → Embed a map → Copy HTML and paste either the full <iframe> code or the https:// URL into Google Maps Embed URL, then click Save Changes.",
    ],
    fields: [
      {
        name: "WhatsApp Number",
        desc: "Powers every 'Order on WhatsApp', 'Send Rx on WhatsApp', and Product Configurator button across the site.",
      },
      {
        name: "Location Fallback Note",
        desc: "Shown in a styled address card if you leave the Google Maps Embed URL empty.",
      },
    ],
    tips: [
      "After saving a new WhatsApp number, click any 'Order on WhatsApp' link on the storefront to confirm wa.me/92... opens the right chat.",
    ],
    actions: [
      {
        label: "Edit Shop & WhatsApp Settings →",
        href: "/admin/settings?tab=contact",
      },
    ],
  },
  {
    id: "lenses",
    num: "06",
    title: "Prescription Lens Prices & Packages",
    badge: "Optical",
    summary:
      "Updating the 4 Lens Cards in Admin automatically syncs 3 parts of your store: Homepage Simulator, Product Price Calculator, and AI Stylist.",
    keywords: [
      "lens",
      "lenses",
      "price",
      "blue-cut",
      "photochromic",
      "progressive",
      "hi-index",
      "calculator",
      "prescription",
      "rx",
    ],
    steps: [
      "Open Theme & Studio Customizer → Tab 2: Hero Photo & Widgets and scroll to Custom Lens Options.",
      "Ensure the Lens Guide section is toggled ON if you want customers to explore coatings on the homepage.",
      "Edit each card's Title, Badge Pill, Description, and Starting Price / Hint, then click Save Changes.",
      "Because Product Pages read directly from these cards, changing a price hint updates the 'Estimated Fitted Total' on every frame page right away.",
    ],
    fields: [
      {
        name: "Valid Price Hint Formats",
        desc: "Write 'From PKR 2,500' or 'PKR 3,200' for automatic addition to frame prices, 'Free' or 'Included' for PKR 0, or 'Quote on WhatsApp' if price varies by Rx.",
      },
    ],
    tips: [
      "Keep descriptions short and benefit-focused (1–2 sentences) so mobile shoppers can compare packages quickly.",
    ],
    actions: [
      {
        label: "Edit Lens Prices & Cards →",
        href: "/admin/settings?tab=widgets",
      },
    ],
  },
  {
    id: "ai-tryon",
    num: "07",
    title: "AI Optical Stylist Chatbot & Virtual Try-On",
    badge: "AI & Widgets",
    summary:
      "Control the floating AI assistant, inspect live Gemini status, feed your shop policies to the AI, and toggle Virtual Face Try-On.",
    keywords: [
      "ai",
      "chatbot",
      "bot",
      "gemini",
      "faq",
      "delivery",
      "returns",
      "notes",
      "virtual try-on",
      "3d",
      "face",
    ],
    steps: [
      "Open Theme & Studio Customizer → Tab 2: Hero Photo & Widgets.",
      "Check the AI Optical Stylist Chatbot status pill: green ('AI Live · gemini') means full AI replies are active; amber ('API Key Needed') means live database search fallback is active.",
      "Toggle AI Optical Stylist Chatbot ON for interactive Q&A + live product cards, or turn it OFF to make the bottom-right bubble open WhatsApp directly.",
      "When ON, fill in 'Shop FAQ, Delivery & Return Notes for the AI' (e.g., Karachi COD charges, nationwide delivery times, free eye test in-store, 7-day exchange rule) — the AI reads these notes on every customer question.",
      "Toggle 'Virtual Face Try-On & 3D Models' ON when you want the 'Try On Face' camera mode shown on product pages, or OFF to hide it cleanly.",
    ],
    tips: [
      "Never write passwords or private internal info inside AI Business Notes — anything in that box helps answer customer questions.",
      "The AI automatically stays truthful to your live catalog and will only recommend active products in your Inventory.",
    ],
    actions: [
      {
        label: "Configure AI Chatbot & Widgets →",
        href: "/admin/settings?tab=widgets",
      },
    ],
  },
  {
    id: "theme-troubleshooting",
    num: "08",
    title: "Themes, Page Copy & Quick Troubleshooting",
    badge: "Design & Help",
    summary:
      "Customize colors, background couture prints, announcement bar promos, headlines, and fix common hiccups in seconds.",
    keywords: [
      "theme",
      "color",
      "preset",
      "print",
      "background",
      "announcement",
      "copy",
      "heading",
      "about",
      "collection",
      "troubleshooting",
      "not updating",
      "error",
    ],
    steps: [
      "Tab 1 (Theme & Layout): choose from 4 curated presets or select Custom Colors, pick Hero Layout (Bento, Cinematic, or Split), Card Style, and Couture Background Print + opacity.",
      "Tab 2 (Hero Photo & Widgets): toggle the Top Announcement Bar ribbon, edit promo text, and toggle the Face Shape Guide.",
      "Tabs 4 & 5 (Home Page Copy / Collection & About): update every section heading, CTA button label, About story paragraphs, and service bullets.",
      "Always click Save Changes before leaving Settings.",
    ],
    fields: [
      {
        name: "Edits not visible right away?",
        desc: "Verify you clicked Save Changes and saw the confirmation toast, then refresh the storefront tab (Ctrl+R / pull to refresh).",
      },
      {
        name: "WhatsApp link not opening?",
        desc: "Check Tab 3 to ensure WhatsApp Number starts with '92' followed by 10 digits (e.g., 923213763432) without extra words.",
      },
      {
        name: "Image upload rejected?",
        desc: "Confirm each photo is JPEG, PNG, or WebP, under 5 MB, and the product has fewer than 8 images.",
      },
      {
        name: "Google Map box shows fallback text?",
        desc: "Make sure you copied the Embed iframe URL from Google Maps Share → Embed a map (starts with https://www.google.com/maps...).",
      },
    ],
    tips: [
      "Click Save as PDF / Print at the top of this page to save a clean copy you can forward on WhatsApp anytime.",
    ],
    actions: [
      { label: "Theme & Layout →", href: "/admin/settings?tab=theme" },
      { label: "Home Copy →", href: "/admin/settings?tab=home" },
      { label: "Collection & About →", href: "/admin/settings?tab=pages" },
    ],
  },
];

export default function AdminGuidePage() {
  const [query, setQuery] = useState("");

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GUIDE_SECTIONS;
    return GUIDE_SECTIONS.filter((sec) => {
      const hay = [
        sec.title,
        sec.summary,
        sec.badge,
        ...sec.keywords,
        ...sec.steps,
        ...(sec.fields ?? []).flatMap((f) => [f.name, f.desc]),
        ...sec.tips,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query]);

  const matchIds = new Set(filteredSections.map((s) => s.id));

  return (
    <div className="space-y-6 pb-12 print:space-y-5 print:pb-0">
      {/* Header Banner */}
      <section className="rounded-2xl border border-foreground/10 bg-surface p-6 shadow-sm sm:p-8 print:rounded-none print:border-0 print:border-b print:border-slate-300 print:bg-white print:px-0 print:pt-0 print:pb-5 print:shadow-none">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-semibold tracking-[0.18em] text-accent uppercase print:text-blue-700">
              MEHAR FOR EYES · ADMIN PLAYBOOK
            </p>
            <h1 className="mt-2 font-display text-3xl tracking-tight text-foreground sm:text-4xl print:text-slate-900">
              Admin Portal Guide
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-foreground/75 print:text-slate-700">
              Everything on your website — products, photos, hero slides,
              anatomy pins, WhatsApp numbers, address, map, lens prices, and AI
              chatbot notes — can be edited right here without touching code.
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 sm:items-end print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
            >
              <span>Save as PDF / Print</span>
              <span>⎙</span>
            </button>
            <p className="text-[11px] text-foreground/55">
              Choose &ldquo;Save as PDF&rdquo; in the print dialog to share on
              WhatsApp.
            </p>
          </div>
        </div>

        {/* Search & Quick Jump (hidden when printing) */}
        <div className="mt-6 space-y-3 border-t border-foreground/10 pt-5 print:hidden">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guide (e.g., WhatsApp, map, lens, photo, carousel, AI)…"
              aria-label="Search Admin Guide"
              className="min-h-10 w-full rounded-lg border border-foreground/15 bg-background px-4 text-sm text-foreground placeholder:text-foreground/45 focus:border-accent focus:outline-none sm:max-w-md"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-foreground/15 bg-background px-3.5 text-xs font-medium text-foreground/80 hover:border-accent hover:text-accent"
              >
                Clear search ({filteredSections.length} shown)
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {GUIDE_SECTIONS.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={() => {
                  if (query && !matchIds.has(sec.id)) {
                    setQuery("");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-foreground/15 bg-background px-3 py-1 text-xs font-medium text-foreground/80 transition hover:border-accent hover:text-accent"
              >
                <span className="font-mono text-[10px] text-accent">
                  {sec.num}
                </span>
                <span>{sec.badge}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Empty Search Notice (hidden on print because print always outputs all sections) */}
      {filteredSections.length === 0 ? (
        <div className="rounded-xl border border-foreground/10 bg-surface p-8 text-center print:hidden">
          <p className="font-display text-lg text-foreground">
            No guide sections match &ldquo;{query}&rdquo;
          </p>
          <p className="mt-1 text-sm text-foreground/65">
            Try searching for products, photos, carousel, lens, map, WhatsApp,
            or AI.
          </p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="mt-4 inline-flex min-h-9 items-center rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
          >
            Show all {GUIDE_SECTIONS.length} sections
          </button>
        </div>
      ) : null}

      {/* Guide Sections */}
      <div className="space-y-5 print:space-y-4">
        {GUIDE_SECTIONS.map((sec) => {
          const matches = matchIds.has(sec.id);
          return (
            <section
              key={sec.id}
              id={sec.id}
              className={`print-avoid-break scroll-mt-6 rounded-2xl border border-foreground/10 bg-surface p-5 shadow-xs sm:p-7 print:rounded-xl print:border-slate-300 print:bg-white print:p-5 print:shadow-none ${
                matches ? "block" : "hidden print:block"
              }`}
            >
              <div className="flex flex-col gap-3 border-b border-foreground/10 pb-4 sm:flex-row sm:items-start sm:justify-between print:border-slate-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-md bg-accent/15 px-2 py-0.5 font-mono text-xs font-bold text-accent print:bg-blue-50 print:text-blue-700">
                      {sec.num}
                    </span>
                    <span className="rounded-full border border-foreground/15 bg-background px-2.5 py-0.5 text-[11px] font-medium text-foreground/70 print:border-slate-300 print:bg-slate-50 print:text-slate-700">
                      {sec.badge}
                    </span>
                  </div>
                  <h2 className="mt-2 font-display text-xl text-foreground sm:text-2xl print:text-slate-900">
                    {sec.title}
                  </h2>
                  <p className="mt-1 text-sm text-foreground/75 print:text-slate-700">
                    {sec.summary}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 print:hidden">
                  {sec.actions.map((action) => (
                    <Link
                      key={action.href + action.label}
                      href={action.href}
                      className="inline-flex min-h-9 shrink-0 items-center rounded-lg border border-foreground/15 bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:border-accent hover:text-accent"
                    >
                      {action.label}
                    </Link>
                  ))}
                </div>
              </div>

              {/* Numbered Steps */}
              <ol className="mt-4 space-y-2.5">
                {sec.steps.map((step, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 text-sm leading-relaxed text-foreground/90 print:text-slate-800"
                  >
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-accent/35 bg-accent/10 font-mono text-[11px] font-bold text-accent print:border-blue-300 print:bg-blue-50 print:text-blue-700">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              {/* Key Fields / Reference Notes */}
              {sec.fields && sec.fields.length > 0 ? (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {sec.fields.map((field) => (
                    <div
                      key={field.name}
                      className="rounded-xl border border-foreground/10 bg-background/80 p-3.5 print:border-slate-200 print:bg-slate-50"
                    >
                      <p className="text-xs font-semibold text-foreground print:text-slate-900">
                        {field.name}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-foreground/70 print:text-slate-700">
                        {field.desc}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* Practical Tips */}
              {sec.tips.length > 0 ? (
                <div className="mt-4 rounded-xl border border-accent/25 bg-accent/10 px-4 py-3 print:border-blue-200 print:bg-blue-50">
                  <p className="font-mono text-[10px] font-bold tracking-wider text-accent uppercase print:text-blue-800">
                    Quick Tips
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {sec.tips.map((tip, i) => (
                      <li
                        key={i}
                        className="text-xs leading-relaxed text-foreground/85 print:text-slate-800"
                      >
                        • {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
