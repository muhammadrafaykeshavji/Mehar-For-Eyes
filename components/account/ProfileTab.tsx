"use client";

import { type FormEvent, useState } from "react";
import { useCustomer } from "@/components/CustomerProvider";
import { customerFetch, type Customer } from "@/lib/customer-types";

export function ProfileTab({
  customer,
  onUpdated,
}: {
  customer: Customer;
  onUpdated: () => Promise<void>;
}) {
  const { logout } = useCustomer();

  const [fullName, setFullName] = useState(customer.fullName);
  const [phone, setPhone] = useState(customer.phone);
  const [addressLine, setAddressLine] = useState(customer.addressLine);
  const [city, setCity] = useState(customer.city || "Karachi");
  const [notes, setNotes] = useState(customer.notes);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    setProfileErr(null);
    try {
      const res = await customerFetch("/api/customer/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, phone, addressLine, city, notes }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setProfileErr(data.error ?? "Could not update profile.");
        return;
      }
      setProfileMsg("Profile & delivery address saved.");
      await onUpdated();
    } catch {
      setProfileErr("Network error while saving profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingPw(true);
    setPwMsg(null);
    setPwErr(null);
    try {
      const res = await customerFetch("/api/customer/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPwErr(data.error ?? "Could not update password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setPwMsg("Password updated and other devices signed out.");
    } catch {
      setPwErr("Network error while updating password.");
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Profile & Delivery Address */}
      <form
        onSubmit={saveProfile}
        className="rounded-2xl border border-foreground/15 bg-surface p-5 space-y-4"
      >
        <div>
          <h2 className="font-display text-xl font-bold text-foreground">
            Profile &amp; Delivery Address
          </h2>
          <p className="text-xs text-foreground/65">
            Email: <strong className="text-foreground">{customer.email}</strong>
          </p>
        </div>

        {profileErr ? (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-700">
            {profileErr}
          </div>
        ) : null}
        {profileMsg ? (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700">
            {profileMsg}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
              Phone / WhatsApp
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
            Default Street Address
          </label>
          <input
            type="text"
            value={addressLine}
            onChange={(e) => setAddressLine(e.target.value)}
            placeholder="House / Flat, Street, Sector / Area"
            className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
          />
        </div>

        <div>
          <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
            City
          </label>
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
          />
        </div>

        <div>
          <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
            Style / Fit Preferences
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Prefer lightweight titanium, wider bridge…"
            className="mt-1 block w-full rounded-xl border border-foreground/20 bg-background p-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#15181E] px-5 py-2 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent disabled:opacity-50"
        >
          {savingProfile ? "Saving…" : "Save Profile"}
        </button>
      </form>

      {/* Security / Change Password */}
      <div className="space-y-5">
        <form
          onSubmit={savePassword}
          className="rounded-2xl border border-foreground/15 bg-surface p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-xl font-bold text-foreground">
              Security &amp; Password
            </h2>
            <p className="text-xs text-foreground/65">
              Update your account password (minimum 8 characters).
            </p>
          </div>

          {pwErr ? (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-700">
              {pwErr}
            </div>
          ) : null}
          {pwMsg ? (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700">
              {pwMsg}
            </div>
          ) : null}

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
              Current Password *
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
              New Password (8+ chars) *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={savingPw}
            className="inline-flex min-h-10 items-center justify-center rounded-full border border-foreground/20 bg-background px-5 py-2 font-mono text-xs font-bold tracking-wider text-foreground uppercase hover:border-accent disabled:opacity-50"
          >
            {savingPw ? "Updating…" : "Change Password"}
          </button>
        </form>

        <div className="rounded-2xl border border-foreground/15 bg-surface p-5 flex items-center justify-between">
          <div>
            <p className="font-display text-base font-bold text-foreground">
              Sign out of this device
            </p>
            <p className="text-xs text-foreground/65">
              Your saved frames &amp; prescriptions stay safe in your account.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-full border border-red-500/35 px-4 py-2 font-mono text-xs font-bold text-red-600 uppercase hover:bg-red-500/10"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
