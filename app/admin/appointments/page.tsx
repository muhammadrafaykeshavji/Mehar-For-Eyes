"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  APPOINTMENT_SERVICES,
  APPOINTMENT_STATUS_META,
  type AdminCustomerSummary,
  type Appointment,
  type AppointmentStatus,
} from "@/lib/customer-types";
import { tryBuildWhatsAppLink } from "@/lib/whatsapp";

const APPT_STATUSES: AppointmentStatus[] = [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
];

export default function AdminAppointmentsAndClientsPage() {
  const [view, setView] = useState<"appointments" | "clients">("appointments");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [draftStatus, setDraftStatus] = useState<
    Record<string, AppointmentStatus>
  >({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [featureStatus, setFeatureStatus] = useState<{
    portal: boolean;
    appointments: boolean;
  } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [aRes, cRes, sRes] = await Promise.all([
        fetch("/api/admin/appointments", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/admin/customers", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/admin/settings", {
          credentials: "include",
          cache: "no-store",
        }).catch(() => null),
      ]);
      if (sRes?.ok) {
        const sData = (await sRes.json().catch(() => null)) as {
          show_customer_portal?: boolean;
          show_appointments?: boolean;
        } | null;
        if (sData) {
          setFeatureStatus({
            portal: sData.show_customer_portal ?? true,
            appointments: sData.show_appointments ?? false,
          });
        }
      }
      if (!aRes.ok || !cRes.ok) {
        setError("Could not load appointments or registered clients.");
        return;
      }
      setError(null);
      const aData = (await aRes.json()) as { appointments?: Appointment[] };
      const cData = (await cRes.json()) as {
        customers?: AdminCustomerSummary[];
      };

      const appts = Array.isArray(aData.appointments)
        ? aData.appointments
        : [];
      setAppointments(appts);
      setCustomers(Array.isArray(cData.customers) ? cData.customers : []);

      const st: Record<string, AppointmentStatus> = {};
      const nt: Record<string, string> = {};
      for (const a of appts) {
        st[a.id] = a.status;
        nt[a.id] = a.adminNotes;
      }
      setDraftStatus(st);
      setDraftNotes(nt);
    } catch {
      setError("Network error while loading data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (active) await loadAll();
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadAll]);

  const filteredAppointments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.customerName.toLowerCase().includes(q) ||
        a.customerPhone.toLowerCase().includes(q) ||
        a.preferredDate.includes(q)
      );
    });
  }, [appointments, statusFilter, search]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q),
    );
  }, [customers, search]);

  async function saveAppointment(id: string) {
    setSavingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/appointments/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: draftStatus[id],
          adminNotes: draftNotes[id] ?? "",
        }),
      });
      if (!res.ok) {
        setError("Could not update appointment.");
        return;
      }
      await loadAll();
    } catch {
      setError("Network error while updating appointment.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-foreground/10 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-accent uppercase">
              Clientele &amp; Bookings
            </span>
            {featureStatus ? (
              featureStatus.portal && featureStatus.appointments ? (
                <span className="inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-400">
                  Online Booking: ON
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-400">
                  <span>Online Booking: OFF (Walk-in Mode)</span>
                  <Link
                    href="/admin/settings?tab=widgets"
                    className="underline hover:text-amber-300"
                  >
                    Turn ON in Settings →
                  </Link>
                </span>
              )
            ) : null}
          </div>
          <h1 className="mt-2 font-display text-2xl text-foreground sm:text-3xl">
            Appointments &amp; Registered Clients
          </h1>
          <p className="mt-1 text-sm text-foreground/65">
            Confirm in-store eye test slots and inspect registered customer
            accounts.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setView("appointments")}
            className={`min-h-10 rounded-lg border px-4 text-xs font-semibold transition ${
              view === "appointments"
                ? "border-accent bg-accent text-white"
                : "border-foreground/15 bg-surface text-foreground"
            }`}
          >
            Appointments ({appointments.length})
          </button>
          <button
            type="button"
            onClick={() => setView("clients")}
            className={`min-h-10 rounded-lg border px-4 text-xs font-semibold transition ${
              view === "clients"
                ? "border-accent bg-accent text-white"
                : "border-foreground/15 bg-surface text-foreground"
            }`}
          >
            Registered Clients ({customers.length})
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-foreground">
          {error}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 rounded-xl border border-foreground/10 bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        {view === "appointments" ? (
          <div className="flex flex-wrap gap-1.5">
            {["all", ...APPT_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition ${
                  statusFilter === st
                    ? "border-accent bg-accent text-white"
                    : "border-foreground/15 bg-background text-foreground/75 hover:border-accent"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs font-medium text-foreground/70">
            Total registered client accounts: {customers.length}
          </p>
        )}

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, phone…"
          className="min-h-10 rounded-lg border border-foreground/15 bg-background px-3.5 text-sm text-foreground lg:w-64"
        />
      </div>

      {loading ? (
        <div className="rounded-xl border border-foreground/10 bg-surface p-10 text-center text-sm text-foreground/65">
          Loading…
        </div>
      ) : view === "appointments" ? (
        filteredAppointments.length === 0 ? (
          <div className="rounded-xl border border-foreground/10 bg-surface p-10 text-center text-sm text-foreground/65">
            No appointments found.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAppointments.map((appt) => {
              const meta = APPOINTMENT_STATUS_META[appt.status];
              const svcLabel =
                APPOINTMENT_SERVICES.find((s) => s.id === appt.serviceType)
                  ?.label ?? appt.serviceType;
              const wa = tryBuildWhatsAppLink(
                `Assalam-o-Alaikum ${appt.customerName} — confirming your Mehar for Eyes appointment on ${appt.preferredDate} (${appt.preferredSlot}).`,
                appt.customerPhone,
              );
              return (
                <div
                  key={appt.id}
                  className="rounded-xl border border-foreground/10 bg-surface p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg text-foreground">
                          {svcLabel}
                        </h2>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-accent">
                        {appt.preferredDate} · {appt.preferredSlot}
                      </p>
                      <p className="mt-1 text-xs text-foreground/75">
                        <strong>{appt.customerName}</strong> ·{" "}
                        {appt.customerPhone}
                        {appt.customerEmail ? ` · ${appt.customerEmail}` : ""}
                      </p>
                      {appt.notes ? (
                        <p className="mt-1 text-xs text-foreground/65">
                          Note: {appt.notes}
                        </p>
                      ) : null}
                    </div>
                    {wa ? (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        WhatsApp Client ↗
                      </a>
                    ) : null}
                  </div>

                  <div className="grid gap-3 rounded-lg border border-foreground/10 bg-background p-3 sm:grid-cols-[11rem_1fr_auto] sm:items-end">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-foreground/60">
                        Status
                      </label>
                      <select
                        value={draftStatus[appt.id] ?? appt.status}
                        onChange={(e) =>
                          setDraftStatus((prev) => ({
                            ...prev,
                            [appt.id]: e.target.value as AppointmentStatus,
                          }))
                        }
                        className="mt-1 block min-h-9 w-full rounded-lg border border-foreground/15 bg-surface px-2.5 text-xs text-foreground"
                      >
                        {APPT_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {APPOINTMENT_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-foreground/60">
                        Shop Note
                      </label>
                      <input
                        type="text"
                        value={draftNotes[appt.id] ?? ""}
                        onChange={(e) =>
                          setDraftNotes((prev) => ({
                            ...prev,
                            [appt.id]: e.target.value,
                          }))
                        }
                        placeholder="Confirmation note for client…"
                        className="mt-1 block min-h-9 w-full rounded-lg border border-foreground/15 bg-surface px-3 text-xs text-foreground"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={savingId === appt.id}
                      onClick={() => void saveAppointment(appt.id)}
                      className="min-h-9 rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {savingId === appt.id ? "Saving…" : "Save"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="overflow-x-auto rounded-xl border border-foreground/10 bg-surface">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-foreground/10 bg-background/60 text-[11px] font-semibold tracking-wider text-foreground/55 uppercase">
                <th className="py-3 pr-3 pl-5">Client</th>
                <th className="px-3 py-3">Contact</th>
                <th className="px-3 py-3">City</th>
                <th className="px-3 py-3">Activity</th>
                <th className="py-3 pr-5 pl-3">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10 text-xs">
              {filteredCustomers.map((c) => (
                <tr key={c.id} className="hover:bg-background/40">
                  <td className="py-3.5 pr-3 pl-5 font-semibold text-foreground">
                    {c.fullName}
                  </td>
                  <td className="px-3 py-3.5 text-foreground/75">
                    <p>{c.email}</p>
                    {c.phone ? (
                      <p className="text-foreground/55">{c.phone}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3.5 text-foreground/75">{c.city}</td>
                  <td className="px-3 py-3.5 font-mono text-[11px] text-foreground/75">
                    {c.orderCount} orders · {c.appointmentCount} appts ·{" "}
                    {c.wishlistCount} saved
                  </td>
                  <td className="py-3.5 pr-5 pl-3 text-foreground/60">
                    {new Date(c.createdAt).toLocaleDateString("en-PK")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
