"use client";

import { type FormEvent, useState } from "react";
import { customerFetch, type Prescription } from "@/lib/customer-types";

type RxFormState = {
  label: string;
  odSph: string;
  odCyl: string;
  odAxis: string;
  odAdd: string;
  osSph: string;
  osCyl: string;
  osAxis: string;
  osAdd: string;
  pd: string;
  notes: string;
  isDefault: boolean;
};

const emptyRxForm: RxFormState = {
  label: "",
  odSph: "",
  odCyl: "",
  odAxis: "",
  odAdd: "",
  osSph: "",
  osCyl: "",
  osAxis: "",
  osAdd: "",
  pd: "",
  notes: "",
  isDefault: false,
};

export function PrescriptionsTab({
  prescriptions,
  onReload,
}: {
  prescriptions: Prescription[];
  onReload: () => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<RxFormState>(emptyRxForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openNew() {
    setEditingId(null);
    setForm({ ...emptyRxForm, isDefault: prescriptions.length === 0 });
    setError(null);
    setFormOpen(true);
  }

  function openEdit(rx: Prescription) {
    setEditingId(rx.id);
    setForm({
      label: rx.label,
      odSph: rx.odSph,
      odCyl: rx.odCyl,
      odAxis: rx.odAxis,
      odAdd: rx.odAdd,
      osSph: rx.osSph,
      osCyl: rx.osCyl,
      osAxis: rx.osAxis,
      osAdd: rx.osAdd,
      pd: rx.pd,
      notes: rx.notes,
      isDefault: rx.isDefault,
    });
    setError(null);
    setFormOpen(true);
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const url = editingId
        ? `/api/customer/prescriptions/${editingId}`
        : "/api/customer/prescriptions";
      const res = await customerFetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save prescription.");
        setBusy(false);
        return;
      }
      setFormOpen(false);
      setEditingId(null);
      await onReload();
    } catch {
      setError("Network error while saving prescription.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setBusy(true);
    try {
      await customerFetch(`/api/customer/prescriptions/${id}`, {
        method: "DELETE",
      });
      await onReload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">
            Eye Prescription Vault (Rx)
          </h2>
          <p className="text-xs text-foreground/65">
            Store your Right (OD) &amp; Left (OS) power values and Pupillary
            Distance for fast re-orders.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center rounded-full bg-[#15181E] px-5 py-2.5 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent"
        >
          + Add Prescription
        </button>
      </div>

      {formOpen ? (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#5AA2E6]/50 bg-[#DCE2EC]/55 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">
              {editingId ? "Edit Prescription" : "New Optical Prescription"}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="font-mono text-xs text-foreground/60 hover:text-foreground"
            >
              Cancel ✕
            </button>
          </div>

          {error ? (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-700">
              {error}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
                Label *
              </label>
              <input
                type="text"
                required
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="e.g. Distance 2026 / Reading / Progressive"
                className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
                PD (Pupillary Distance)
              </label>
              <input
                type="text"
                value={form.pd}
                onChange={(e) => setForm({ ...form, pd: e.target.value })}
                placeholder="e.g. 63 mm or 31.5 / 31.5"
                className="mt-1 block min-h-10 w-full rounded-xl border border-foreground/20 bg-background px-3 text-sm"
              />
            </div>
          </div>

          {/* Right Eye (OD) */}
          <div className="rounded-xl border border-foreground/12 bg-background/80 p-3.5">
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#2B6CB0] uppercase">
              Right Eye (OD)
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { key: "odSph", label: "SPH", ph: "-1.50" },
                { key: "odCyl", label: "CYL", ph: "-0.50" },
                { key: "odAxis", label: "AXIS", ph: "90" },
                { key: "odAdd", label: "ADD", ph: "+1.75" },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block font-mono text-[9.5px] text-foreground/65 uppercase">
                    {f.label}
                  </label>
                  <input
                    type="text"
                    value={form[f.key as keyof RxFormState] as string}
                    onChange={(e) =>
                      setForm({ ...form, [f.key]: e.target.value })
                    }
                    placeholder={f.ph}
                    className="mt-1 block min-h-9 w-full rounded-lg border border-foreground/15 bg-surface px-2.5 font-mono text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Left Eye (OS) */}
          <div className="rounded-xl border border-foreground/12 bg-background/80 p-3.5">
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#2B6CB0] uppercase">
              Left Eye (OS)
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { key: "osSph", label: "SPH", ph: "-1.75" },
                { key: "osCyl", label: "CYL", ph: "-0.25" },
                { key: "osAxis", label: "AXIS", ph: "85" },
                { key: "osAdd", label: "ADD", ph: "+1.75" },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block font-mono text-[9.5px] text-foreground/65 uppercase">
                    {f.label}
                  </label>
                  <input
                    type="text"
                    value={form[f.key as keyof RxFormState] as string}
                    onChange={(e) =>
                      setForm({ ...form, [f.key]: e.target.value })
                    }
                    placeholder={f.ph}
                    className="mt-1 block min-h-9 w-full rounded-lg border border-foreground/15 bg-surface px-2.5 font-mono text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-foreground/70">
              Doctor / Optometrist Notes
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Clinic name, exam date, prism, or lens instructions…"
              className="mt-1 block w-full rounded-xl border border-foreground/20 bg-background p-2.5 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) =>
                setForm({ ...form, isDefault: e.target.checked })
              }
              className="h-4 w-4 accent-[#2B6CB0]"
            />
            <span>Set as my default prescription for checkout</span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#15181E] px-6 py-2 font-mono text-xs font-bold tracking-wider text-[#F4F2EC] uppercase hover:bg-accent disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save Prescription"}
          </button>
        </form>
      ) : null}

      {prescriptions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-foreground/20 p-8 text-center">
          <p className="font-display text-lg font-bold text-foreground">
            No prescriptions saved yet
          </p>
          <p className="mt-1 text-xs text-foreground/65">
            Save your optical numbers once so you can attach them to any future
            frame order in 1 click.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {prescriptions.map((rx) => (
            <div
              key={rx.id}
              className="rounded-2xl border border-foreground/15 bg-surface p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-foreground">
                      {rx.label}
                    </h3>
                    {rx.isDefault ? (
                      <span className="rounded-full bg-[#D8ECFF] px-2.5 py-0.5 font-mono text-[9.5px] font-bold text-[#2B6CB0] uppercase">
                        Default
                      </span>
                    ) : null}
                  </div>
                  {rx.pd ? (
                    <p className="mt-0.5 font-mono text-[11px] text-foreground/65">
                      PD: <strong className="text-foreground">{rx.pd}</strong>
                    </p>
                  ) : null}
                </div>
                <div className="flex gap-2 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() => openEdit(rx)}
                    className="text-accent hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(rx.id)}
                    className="text-red-600 hover:underline disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10 text-[10px] text-foreground/55 uppercase">
                      <th className="py-1.5 pr-2">Eye</th>
                      <th className="px-2 py-1.5">SPH</th>
                      <th className="px-2 py-1.5">CYL</th>
                      <th className="px-2 py-1.5">AXIS</th>
                      <th className="pl-2 py-1.5">ADD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-foreground/10">
                    <tr>
                      <td className="py-1.5 pr-2 font-bold text-[#2B6CB0]">OD (R)</td>
                      <td className="px-2 py-1.5">{rx.odSph || "—"}</td>
                      <td className="px-2 py-1.5">{rx.odCyl || "—"}</td>
                      <td className="px-2 py-1.5">{rx.odAxis || "—"}</td>
                      <td className="pl-2 py-1.5">{rx.odAdd || "—"}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-2 font-bold text-[#2B6CB0]">OS (L)</td>
                      <td className="px-2 py-1.5">{rx.osSph || "—"}</td>
                      <td className="px-2 py-1.5">{rx.osCyl || "—"}</td>
                      <td className="px-2 py-1.5">{rx.osAxis || "—"}</td>
                      <td className="pl-2 py-1.5">{rx.osAdd || "—"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {rx.notes ? (
                <p className="mt-3 text-xs text-foreground/70 italic">
                  {rx.notes}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
