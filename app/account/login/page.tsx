"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useEffect, useState } from "react";
import { useCustomer } from "@/components/CustomerProvider";
import type { Customer } from "@/lib/customer-types";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/account";
  }
  return raw;
}

function CustomerLoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const { features, customer, setCustomerSession } = useCustomer();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (features.showCustomerPortal && customer) {
      router.replace(nextPath);
    }
  }, [features.showCustomerPortal, customer, nextPath, router]);

  if (!features.showCustomerPortal) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-14 text-center sm:py-20">
        <div className="rounded-3xl border border-foreground/15 bg-background/95 p-8 shadow-md">
          <span className="inline-flex rounded-full bg-[#DCE2EC] px-3 py-1 font-mono text-[10px] font-bold tracking-widest text-foreground/75 uppercase">
            Client Portal Offline
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold text-foreground">
            Client Portal is Currently Offline
          </h1>
          <p className="mt-2 text-sm text-foreground/70">
            Explore our frames online and contact us on WhatsApp or visit the
            shop directly.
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

  const portalCapabilities = [
    "saved frames",
    "eye prescriptions",
    ...(features.showOnlineOrdering ? ["optical orders"] : []),
    ...(features.showAppointments ? ["fitting appointments"] : []),
  ];
  const capabilitiesText =
    portalCapabilities.length > 1
      ? `${portalCapabilities.slice(0, -1).join(", ")}, and ${portalCapabilities[portalCapabilities.length - 1]}`
      : portalCapabilities[0];

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/customer/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        customer?: Customer;
        token?: string;
      };
      if (!res.ok || !data.customer) {
        setError(data.error ?? "Invalid email or password.");
        setLoading(false);
        return;
      }
      setCustomerSession(data.customer, data.token);
      router.replace(nextPath);
    } catch {
      setError("Could not reach the server. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 sm:py-20">
      <div className="rounded-3xl border border-foreground/15 bg-background/95 p-6 shadow-[0_18px_45px_rgba(21,24,30,0.08)] backdrop-blur-md sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#5AA2E6]/40 bg-[#D8ECFF]/70 px-3 py-1 font-mono text-[10px] font-bold tracking-[0.16em] text-[#2B6CB0] uppercase">
          MEHAR ATELIER // CLIENT PORTAL
        </span>
        <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-foreground">
          Client Sign In
        </h1>
        <p className="mt-1.5 text-sm text-foreground/70">
          Access your {capabilitiesText}.
        </p>

        {error ? (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="customer-login-email"
              className="block font-mono text-[10px] font-bold tracking-[0.15em] text-foreground/70 uppercase"
            >
              Email Address
            </label>
            <input
              id="customer-login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-4 text-sm text-foreground focus:border-[#5AA2E6] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="customer-login-password"
              className="block font-mono text-[10px] font-bold tracking-[0.15em] text-foreground/70 uppercase"
            >
              Password
            </label>
            <input
              id="customer-login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-4 text-sm text-foreground focus:border-[#5AA2E6] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#15181E] bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-[0.14em] text-[#F4F2EC] uppercase shadow-md transition hover:border-[#5AA2E6] disabled:opacity-50"
          >
            {loading ? "Signing In…" : "Sign In to Portal →"}
          </button>
        </form>

        <div className="mt-6 border-t border-foreground/12 pt-5 text-center text-xs text-foreground/70">
          New to Mehar for Eyes?{" "}
          <Link
            href={`/account/signup${nextPath !== "/account" ? `?next=${encodeURIComponent(nextPath)}` : ""}`}
            className="font-semibold text-accent hover:underline"
          >
            Create a client account →
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CustomerLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-md px-4 py-16">
          <div className="h-96 animate-pulse rounded-3xl bg-foreground/10" />
        </div>
      }
    >
      <CustomerLoginInner />
    </Suspense>
  );
}
