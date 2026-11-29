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

function CustomerSignupInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const { features, customer, setCustomerSession } = useCustomer();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Karachi");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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
            Client Sign-Up is Currently Offline
          </h1>
          <p className="mt-2 text-sm text-foreground/70">
            Explore our eyewear collection online and message us on WhatsApp or
            visit the shop in person.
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

  const signupCapabilities = [
    "Save your eye prescriptions",
    "bookmark frames",
    ...(features.showOnlineOrdering ? ["place online orders"] : []),
    ...(features.showAppointments ? ["book in-store fittings"] : []),
  ];
  const signupSubtitle = `${signupCapabilities.slice(0, -1).join(", ")}, and ${signupCapabilities[signupCapabilities.length - 1]}.`;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/customer/signup", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, phone, city, password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        customer?: Customer;
        token?: string;
      };
      if (!res.ok || !data.customer) {
        setError(data.error ?? "Could not create your account.");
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
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:py-16">
      <div className="rounded-3xl border border-foreground/15 bg-background/95 p-6 shadow-[0_18px_45px_rgba(21,24,30,0.08)] backdrop-blur-md sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#5AA2E6]/40 bg-[#D8ECFF]/70 px-3 py-1 font-mono text-[10px] font-bold tracking-[0.16em] text-[#2B6CB0] uppercase">
          MEHAR ATELIER // NEW CLIENT
        </span>
        <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-foreground">
          Create Your Optical Account
        </h1>
        <p className="mt-1.5 text-sm text-foreground/70">
          {signupSubtitle}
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
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="signup-name"
                className="block font-mono text-[10px] font-bold tracking-[0.15em] text-foreground/70 uppercase"
              >
                Full Name *
              </label>
              <input
                id="signup-name"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ayesha Siddiqui"
                className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-4 text-sm text-foreground focus:border-[#5AA2E6] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="signup-phone"
                className="block font-mono text-[10px] font-bold tracking-[0.15em] text-foreground/70 uppercase"
              >
                Phone / WhatsApp
              </label>
              <input
                id="signup-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0300-1234567"
                className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-4 text-sm text-foreground focus:border-[#5AA2E6] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="signup-email"
                className="block font-mono text-[10px] font-bold tracking-[0.15em] text-foreground/70 uppercase"
              >
                Email Address *
              </label>
              <input
                id="signup-email"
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
                htmlFor="signup-city"
                className="block font-mono text-[10px] font-bold tracking-[0.15em] text-foreground/70 uppercase"
              >
                City
              </label>
              <input
                id="signup-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Karachi"
                className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-4 text-sm text-foreground focus:border-[#5AA2E6] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="signup-password"
                className="block font-mono text-[10px] font-bold tracking-[0.15em] text-foreground/70 uppercase"
              >
                Password (8+ chars) *
              </label>
              <input
                id="signup-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-4 text-sm text-foreground focus:border-[#5AA2E6] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="signup-confirm"
                className="block font-mono text-[10px] font-bold tracking-[0.15em] text-foreground/70 uppercase"
              >
                Confirm Password *
              </label>
              <input
                id="signup-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 block min-h-11 w-full rounded-xl border border-foreground/20 bg-surface px-4 text-sm text-foreground focus:border-[#5AA2E6] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#15181E] bg-[#15181E] px-6 py-3 font-mono text-xs font-bold tracking-[0.14em] text-[#F4F2EC] uppercase shadow-md transition hover:border-[#5AA2E6] disabled:opacity-50"
          >
            {loading ? "Creating Account…" : "Create Account & Continue →"}
          </button>
        </form>

        <div className="mt-6 border-t border-foreground/12 pt-5 text-center text-xs text-foreground/70">
          Already have a client account?{" "}
          <Link
            href={`/account/login${nextPath !== "/account" ? `?next=${encodeURIComponent(nextPath)}` : ""}`}
            className="font-semibold text-accent hover:underline"
          >
            Sign in →
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CustomerSignupPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-lg px-4 py-16">
          <div className="h-[460px] animate-pulse rounded-3xl bg-foreground/10" />
        </div>
      }
    >
      <CustomerSignupInner />
    </Suspense>
  );
}
