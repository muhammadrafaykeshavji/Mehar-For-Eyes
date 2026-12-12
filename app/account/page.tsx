"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AppointmentsTab } from "@/components/account/AppointmentsTab";
import { OrdersTab } from "@/components/account/OrdersTab";
import { PrescriptionsTab } from "@/components/account/PrescriptionsTab";
import { ProfileTab } from "@/components/account/ProfileTab";
import { useCustomer } from "@/components/CustomerProvider";
import { ProductImage } from "@/components/ProductImage";
import {
  customerFetch,
  ORDER_STATUS_META,
  type Appointment,
  type Order,
  type Prescription,
  type WishlistItem,
} from "@/lib/customer-types";
import { isLowStock } from "@/lib/product-order";

type TabId =
  | "overview"
  | "orders"
  | "prescriptions"
  | "wishlist"
  | "appointments"
  | "profile";

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "orders", label: "Orders" },
  { id: "prescriptions", label: "Rx Vault" },
  { id: "wishlist", label: "Saved Frames" },
  { id: "appointments", label: "Appointments" },
  { id: "profile", label: "Profile" },
];

function AccountPortalInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab") as TabId | null;

  const {
    features,
    customer,
    counts,
    authLoading,
    cartCount,
    setCartOpen,
    refreshCustomer,
    toggleWishlist,
    logout,
  } = useCustomer();

  const portalEnabled = features.showCustomerPortal;
  const appointmentsEnabled = portalEnabled && features.showAppointments;
  const onlineOrderingEnabled = portalEnabled && features.showOnlineOrdering;

  const [orders, setOrders] = useState<Order[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const visibleTabs = TABS.filter((item) => {
    if (item.id === "appointments" && !appointmentsEnabled) return false;
    if (item.id === "orders" && !onlineOrderingEnabled && orders.length === 0) {
      return false;
    }
    return true;
  });

  const tab: TabId =
    requestedTab && visibleTabs.some((t) => t.id === requestedTab)
      ? requestedTab
      : "overview";

  useEffect(() => {
    if (portalEnabled && !authLoading && !customer) {
      router.replace("/account/login?next=/account");
    }
  }, [portalEnabled, authLoading, customer, router]);

  const customerId = portalEnabled ? (customer?.id ?? null) : null;

  const fetchPortalLists = useCallback(async () => {
    if (!customerId) return;
    try {
      const [oRes, rxRes, wRes, aRes] = await Promise.all([
        customerFetch("/api/customer/orders"),
        customerFetch("/api/customer/prescriptions"),
        customerFetch("/api/customer/wishlist"),
        appointmentsEnabled
          ? customerFetch("/api/customer/appointments")
          : Promise.resolve(null),
      ]);
      if (oRes.ok) {
        const d = (await oRes.json()) as { orders?: Order[] };
        setOrders(Array.isArray(d.orders) ? d.orders : []);
      }
      if (rxRes.ok) {
        const d = (await rxRes.json()) as { prescriptions?: Prescription[] };
        setPrescriptions(Array.isArray(d.prescriptions) ? d.prescriptions : []);
      }
      if (wRes.ok) {
        const d = (await wRes.json()) as { items?: WishlistItem[] };
        setWishlist(Array.isArray(d.items) ? d.items : []);
      }
      if (aRes?.ok) {
        const d = (await aRes.json()) as { appointments?: Appointment[] };
        setAppointments(Array.isArray(d.appointments) ? d.appointments : []);
      } else if (!appointmentsEnabled) {
        setAppointments([]);
      }
    } finally {
      setLoadingData(false);
    }
  }, [appointmentsEnabled, customerId]);

  const handleReload = useCallback(async () => {
    await Promise.all([fetchPortalLists(), refreshCustomer()]);
  }, [fetchPortalLists, refreshCustomer]);

  useEffect(() => {
    if (!customerId) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) void fetchPortalLists();
    });
    return () => {
      active = false;
    };
  }, [customerId, fetchPortalLists]);

  function selectTab(nextTab: TabId) {
    router.replace(`/account?tab=${nextTab}`, { scroll: false });
  }

  if (!portalEnabled) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-foreground/15 bg-background/95 p-8 shadow-md">
          <span className="inline-flex rounded-full bg-[#DCE2EC] px-3 py-1 font-mono text-[10px] font-bold tracking-widest text-foreground/75 uppercase">
            Client Portal Offline
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold text-foreground">
            Client Portal is Currently Offline
          </h1>
          <p className="mt-2 text-sm text-foreground/70">
            Browse our frames online and message us on WhatsApp or visit our
            shop in person for prescriptions and fitting help.
          </p>
          <Link
            href="/collection"
            className="mt-6 inline-flex items-center justify-center rounded-full bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
          >
            Browse Collection →
          </Link>
        </div>
      </div>
    );
  }

  if (authLoading || !customer) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-8">
        <div className="h-64 animate-pulse rounded-3xl bg-foreground/10" />
      </div>
    );
  }

  const latestOrder = orders[0];
  const statCards = [
    ...(onlineOrderingEnabled || orders.length > 0
      ? [
          {
            label: "Orders",
            val: orders.length,
            target: "orders" as TabId,
            hint: "Track lab & delivery",
          },
        ]
      : []),
    {
      label: "Rx Vault",
      val: prescriptions.length,
      target: "prescriptions" as TabId,
      hint: "Saved eye prescriptions",
    },
    {
      label: "Saved Frames",
      val: wishlist.length,
      target: "wishlist" as TabId,
      hint: "Your eyewear shortlist",
    },
    ...(appointmentsEnabled
      ? [
          {
            label: "Appointments",
            val: appointments.length,
            target: "appointments" as TabId,
            hint: "Eye tests & fittings",
          },
        ]
      : []),
  ];

  const statsGridCols =
    statCards.length === 4
      ? "lg:grid-cols-4"
      : statCards.length === 3
        ? "lg:grid-cols-3"
        : "lg:grid-cols-2";

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
      {/* Top Portal Banner */}
      <div className="rounded-3xl border border-foreground/15 bg-[#15181E] p-6 text-[#F4F2EC] shadow-xl sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] font-bold tracking-[0.2em] text-[#82C3FF] uppercase">
              MEHAR CLIENT PORTAL // {customer.city.toUpperCase()}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Welcome, {customer.fullName}
            </h1>
            <p className="mt-1 font-mono text-xs text-[#CBD2DC]">
              {customer.email}
              {customer.phone ? ` · ${customer.phone}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onlineOrderingEnabled && cartCount > 0 ? (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="rounded-full border border-[#5AA2E6] bg-[#5AA2E6] px-4 py-2 font-mono text-xs font-bold text-[#15181E] uppercase hover:bg-[#7EC0FF]"
              >
                Open Bag ({cartCount})
              </button>
            ) : null}
            <Link
              href="/collection"
              className="rounded-full border border-white/20 bg-white/10 px-4 py-2 font-mono text-xs font-semibold text-[#F4F2EC] uppercase hover:bg-white/20"
            >
              Browse Frames →
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-full border border-white/15 px-4 py-2 font-mono text-xs text-[#CBD2DC] uppercase hover:border-red-400 hover:text-red-300"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-6 flex flex-wrap gap-2 border-t border-white/10 pt-5">
          {visibleTabs.map((item) => {
            const active = tab === item.id;
            const badge =
              item.id === "orders"
                ? orders.length || counts.orders
                : item.id === "prescriptions"
                  ? prescriptions.length || counts.prescriptions
                  : item.id === "wishlist"
                    ? wishlist.length || counts.wishlist
                    : item.id === "appointments"
                      ? appointments.length || counts.appointments
                      : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 font-mono text-xs font-semibold tracking-wider uppercase transition ${
                  active
                    ? "bg-[#5AA2E6] font-bold text-[#15181E]"
                    : "border border-white/15 bg-white/5 text-[#F4F2EC]/80 hover:bg-white/15"
                }`}
              >
                <span>{item.label}</span>
                {badge !== null ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      active
                        ? "bg-[#15181E]/15 text-[#15181E]"
                        : "bg-white/10 text-[#82C3FF]"
                    }`}
                  >
                    {badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Panel */}
      <div className="mt-7 rounded-3xl border border-foreground/15 bg-background/95 p-5 shadow-md backdrop-blur-md sm:p-8">
        {loadingData ? (
          <div className="py-12 text-center font-mono text-xs text-foreground/60 uppercase">
            Loading your optical portal…
          </div>
        ) : tab === "overview" ? (
          <div className="space-y-8">
            <div className={`grid grid-cols-2 gap-4 ${statsGridCols}`}>
              {statCards.map((card) => (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => selectTab(card.target)}
                  className="rounded-2xl border border-foreground/15 bg-[#DCE2EC]/55 p-5 text-left transition hover:border-[#5AA2E6]"
                >
                  <p className="font-mono text-[10px] font-bold tracking-widest text-[#2B6CB0] uppercase">
                    {card.label}
                  </p>
                  <p className="mt-2 font-display text-3xl font-bold text-foreground">
                    {card.val}
                  </p>
                  <p className="mt-1 text-xs text-foreground/65">{card.hint}</p>
                </button>
              ))}
            </div>

            {latestOrder ? (
              <div className="rounded-2xl border border-foreground/15 bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] font-bold tracking-widest text-accent uppercase">
                      Latest Order
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-foreground">
                      {latestOrder.orderNumber} · PKR{" "}
                      {latestOrder.totalPkr.toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full border px-3 py-1 font-mono text-[10px] font-bold uppercase ${ORDER_STATUS_META[latestOrder.status].badgeClass}`}
                    >
                      {ORDER_STATUS_META[latestOrder.status].label}
                    </span>
                    <button
                      type="button"
                      onClick={() => selectTab("orders")}
                      className="font-mono text-xs font-bold text-accent uppercase hover:underline"
                    >
                      View Details →
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            <div
              className={`grid gap-4 ${
                appointmentsEnabled ? "sm:grid-cols-3" : "sm:grid-cols-2"
              }`}
            >
              <button
                type="button"
                onClick={() => selectTab("prescriptions")}
                className="rounded-2xl border border-foreground/15 bg-surface p-5 text-left hover:border-accent"
              >
                <p className="font-display text-lg font-bold text-foreground">
                  Save Eye Prescription →
                </p>
                <p className="mt-1 text-xs text-foreground/65">
                  Add OD/OS power &amp; PD once for instant{" "}
                  {onlineOrderingEnabled
                    ? "checkout next time"
                    : "WhatsApp & in-store fitting"}
                  .
                </p>
              </button>
              {appointmentsEnabled ? (
                <button
                  type="button"
                  onClick={() => selectTab("appointments")}
                  className="rounded-2xl border border-foreground/15 bg-surface p-5 text-left hover:border-accent"
                >
                  <p className="font-display text-lg font-bold text-foreground">
                    Book In-Store Eye Test →
                  </p>
                  <p className="mt-1 text-xs text-foreground/65">
                    Reserve a refraction or frame fitting slot in Karachi.
                  </p>
                </button>
              ) : null}
              <Link
                href="/collection"
                className="rounded-2xl border border-foreground/15 bg-surface p-5 text-left hover:border-accent"
              >
                <p className="font-display text-lg font-bold text-foreground">
                  Explore Optical Archive →
                </p>
                <p className="mt-1 text-xs text-foreground/65">
                  {features.showVirtualTryOn
                    ? "Try frames in 3D Virtual Try-On or save favorites to wishlist."
                    : "Inspect frames with 2.6× optical loupe zoom or save favorites to wishlist."}
                </p>
              </Link>
            </div>
          </div>
        ) : tab === "orders" ? (
          <OrdersTab orders={orders} onReload={handleReload} />
        ) : tab === "prescriptions" ? (
          <PrescriptionsTab
            prescriptions={prescriptions}
            onReload={handleReload}
          />
        ) : tab === "wishlist" ? (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground">
                Saved Frames ({wishlist.length})
              </h2>
              <p className="text-xs text-foreground/65">
                Frames you&apos;ve bookmarked while browsing the Mehar archive.
              </p>
            </div>

            {wishlist.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-foreground/20 p-10 text-center">
                <p className="font-display text-lg font-bold text-foreground">
                  No saved frames yet
                </p>
                <p className="mt-1 text-xs text-foreground/65">
                  Tap the ♡ icon on any frame card to bookmark it here.
                </p>
                <Link
                  href="/collection"
                  className="mt-5 inline-flex items-center justify-center rounded-full bg-[#15181E] px-5 py-2.5 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
                >
                  Browse Frames →
                </Link>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {wishlist.map((item) => (
                  <div
                    key={item.productId}
                    className="flex flex-col justify-between overflow-hidden rounded-2xl border border-foreground/15 bg-surface shadow-xs"
                  >
                    <Link
                      href={`/collection/${item.slug}`}
                      className="block group"
                    >
                      <div className="relative aspect-[4/3] bg-white">
                        <ProductImage
                          src={item.image || "/images/products/aviator-gold.jpg"}
                          alt={item.name}
                          fill
                          sizes="(max-width: 640px) 100vw, 33vw"
                          className="object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        {!item.inStock ? (
                          <span className="absolute top-2.5 left-2.5 rounded-full border border-white/15 bg-[#15181E]/90 px-2.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider text-white/85 uppercase backdrop-blur-md">
                            Out of Stock
                          </span>
                        ) : isLowStock(item) ? (
                          <span className="absolute top-2.5 left-2.5 rounded-full border border-amber-400/50 bg-amber-500/95 px-2.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider text-slate-950 uppercase shadow-sm backdrop-blur-md">
                            Low Stock · Only {item.stockQuantity} left
                          </span>
                        ) : null}
                      </div>
                      <div className="p-4">
                        <p className="font-mono text-[10px] tracking-wider text-foreground/55 uppercase">
                          {item.brand} · {item.frameShape}
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold text-foreground group-hover:text-accent">
                          {item.name}
                        </h3>
                        <p className="mt-1 font-mono text-xs font-semibold text-foreground">
                          {item.price
                            ? `PKR ${item.price.toLocaleString()}`
                            : "Price on Inquiry"}
                        </p>
                      </div>
                    </Link>
                    <div className="flex items-center justify-between border-t border-foreground/10 px-4 py-3">
                      <Link
                        href={`/collection/${item.slug}`}
                        className="font-mono text-[11px] font-bold text-accent uppercase hover:underline"
                      >
                        Configure Lens →
                      </Link>
                      <button
                        type="button"
                        onClick={async () => {
                          await toggleWishlist(item.productId);
                          await handleReload();
                        }}
                        className="font-mono text-[10.5px] text-red-600 uppercase hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : tab === "appointments" && appointmentsEnabled ? (
          <AppointmentsTab
            customer={customer}
            appointments={appointments}
            onReload={handleReload}
          />
        ) : (
          <ProfileTab customer={customer} onUpdated={handleReload} />
        )}
      </div>
    </div>
  );
}

export default function AccountPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-8">
          <div className="h-64 animate-pulse rounded-3xl bg-foreground/10" />
        </div>
      }
    >
      <AccountPortalInner />
    </Suspense>
  );
}
