"use client";

import { type FormEvent, useState } from "react";
import {
  APPOINTMENT_SERVICES,
  APPOINTMENT_SLOTS,
  APPOINTMENT_STATUS_META,
  customerFetch,
  type Appointment,
  type AppointmentServiceType,
  type Customer,
} from "@/lib/customer-types";

export function AppointmentsTab({
  customer,
  appointments,
  onReload,
}: {
  customer: Customer;
  appointments: Appointment[];
  onReload: () => Promise<void>;
}) {
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const [customerName, setCustomerName] = useState(customer.fullName);
  const [customerPhone, setCustomerPhone] = useState(customer.phone);
  const [serviceType, setServiceType] =
    useState<AppointmentServiceType>("eye_test");
  const [preferredDate, setPreferredDate] = useState(() =>
    new Date(Date.now() + 86400_000).toISOString().slice(0, 10),
  );
  const [preferredSlot, setPreferredSlot] = useState<string>(
    APPOINTMENT_SLOTS[0],
  );
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleBook(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await customerFetch("/api/customer/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          serviceType,
          preferredDate,
          preferredSlot,
          notes,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not book appointment.");
        setBusy(false);
        return;
      }
      setNotes("");
      setSuccessMsg(
        "Appointment requested! Our Karachi desk will confirm your slot shortly.",
      );
      await onReload();
    } catch {
      setError("Network error while booking appointment.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelBooking(id: string) {
    setBusy(true);
    try {
      await customerFetch(`/api/customer/appointments/${id}/cancel`, {
        method: "POST",
      });
      await onReload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-foreground">
          In-Store Eye Tests &amp; Fittings
        </h2>
        <p className="text-xs text-foreground/65">
          Book a computerized eye refraction, personal frame styling, or
          adjustment at our Karachi flagship store.
        </p>
      </div>

      <form
        onSubmit={handleBook}
        className="rounded-2xl border border-foreground/15 bg-[#DCE2EC]/55 p-5 space-y-4"
      >
        <h3 className="font-display text-lg font-bold text-foreground">
          Request an Appointment
        </h3>

        {error ? (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        ) : null}
        {successMsg ? (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700">
            {successMsg}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
              Your Name *
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
              Phone / WhatsApp *
            </label>
            <input
              type="tel"
              required
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="0300-1234567"
              className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {APPOINTMENT_SERVICES.map((svc) => (
            <button
              key={svc.id}
              type="button"
              onClick={() => setServiceType(svc.id)}
              className={`rounded-xl border p-3 text-left transition ${
                serviceType === svc.id
                  ? "border-[#2B6CB0] bg-background ring-1 ring-[#2B6CB0]"
                  : "border-foreground/15 bg-background/60 hover:bg-background"
              }`}
            >
              <p className="font-display text-sm font-bold text-foreground">
                {svc.label}
              </p>
              <p className="mt-0.5 text-[11px] text-foreground/65">{svc.desc}</p>
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
              Preferred Date *
            </label>
            <input
              type="date"
              required
              min={today}
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
              Preferred Time Window *
            </label>
            <select
              value={preferredSlot}
              onChange={(e) => setPreferredSlot(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
            >
              {APPOINTMENT_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
            Notes (Optional)
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Specific frames you'd like ready to try on, or symptoms…"
            className="mt-1 block w-full rounded-xl border border-foreground/20 bg-background p-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#15181E] px-6 py-2.5 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent disabled:opacity-50"
        >
          {busy ? "Booking…" : "Request Appointment →"}
        </button>
      </form>

      {/* Appointment List */}
      <div className="space-y-3">
        <h3 className="font-mono text-xs font-bold tracking-wider text-foreground/65 uppercase">
          Your Bookings ({appointments.length})
        </h3>

        {appointments.length === 0 ? (
          <p className="text-xs text-foreground/60">
            No appointments booked yet.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {appointments.map((appt) => {
              const meta = APPOINTMENT_STATUS_META[appt.status];
              const svc =
                APPOINTMENT_SERVICES.find((s) => s.id === appt.serviceType)
                  ?.label ?? appt.serviceType;
              return (
                <div
                  key={appt.id}
                  className="rounded-2xl border border-foreground/15 bg-surface p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-base font-bold text-foreground">
                        {svc}
                      </p>
                      <p className="font-mono text-xs text-foreground/70">
                        {appt.preferredDate} · {appt.preferredSlot}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                  {appt.notes ? (
                    <p className="text-xs text-foreground/70">{appt.notes}</p>
                  ) : null}
                  {appt.adminNotes ? (
                    <p className="rounded-lg bg-[#D8ECFF]/50 px-3 py-1.5 text-xs text-[#15181E]">
                      <strong>Shop Note:</strong> {appt.adminNotes}
                    </p>
                  ) : null}
                  {appt.status === "pending" || appt.status === "confirmed" ? (
                    <div className="pt-1 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => cancelBooking(appt.id)}
                        className="font-mono text-[10.5px] font-semibold text-red-600 uppercase hover:underline disabled:opacity-50"
                      >
                        Cancel Booking
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
