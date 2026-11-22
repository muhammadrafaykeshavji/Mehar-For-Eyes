"use client";

import { type ChangeEvent, type MouseEvent, useState } from "react";
import { ProductImage } from "@/components/ProductImage";
import {
  defaultHeroSlides,
  type HeroPin,
  type HeroSlide,
} from "@/lib/settings-types";

const MAX_SLIDES = 8;
const MAX_PINS = 5;

interface HeroCarouselEditorProps {
  slides: HeroSlide[];
  onChange: (next: HeroSlide[]) => void;
  onError: (msg: string | null) => void;
  onAuthExpired: () => void;
}

const labelClass =
  "block text-[11px] font-medium text-foreground/75";
const inputClass =
  "mt-1 w-full rounded-lg border border-foreground/20 bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-foreground/35 focus:border-accent focus:outline-none";

export function HeroCarouselEditor({
  slides,
  onChange,
  onError,
  onAuthExpired,
}: HeroCarouselEditorProps) {
  const safeSlides = slides.length > 0 ? slides : defaultHeroSlides;
  const [selectedSlideIdx, setSelectedSlideIdx] = useState(0);
  const [selectedPinIdx, setSelectedPinIdx] = useState(0);
  const [uploading, setUploading] = useState(false);

  const slideIdx = Math.min(selectedSlideIdx, safeSlides.length - 1);
  const current = safeSlides[slideIdx];
  const pinIdx =
    current.pins.length > 0
      ? Math.min(selectedPinIdx, current.pins.length - 1)
      : 0;
  const activePin = current.pins[pinIdx] ?? null;

  async function uploadHeroAsset(file: File): Promise<string | null> {
    const fd = new FormData();
    fd.append("image", file);
    const res = await fetch("/api/admin/site-assets/hero", {
      method: "POST",
      credentials: "include",
      body: fd,
    });
    if (res.status === 401) {
      onAuthExpired();
      return null;
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new Error(data?.error ?? "Could not upload hero image.");
    }
    const data = (await res.json()) as { url: string };
    return data.url;
  }

  async function handleAddSlides(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const available = MAX_SLIDES - safeSlides.length;
    if (available <= 0) {
      onError(`Maximum ${MAX_SLIDES} carousel slides are allowed.`);
      e.target.value = "";
      return;
    }

    setUploading(true);
    onError(null);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, available)) {
        const url = await uploadHeroAsset(file);
        if (url) uploadedUrls.push(url);
      }
      if (uploadedUrls.length > 0) {
        const nextSlides = [
          ...safeSlides,
          ...uploadedUrls.map((url, idx) => {
            const num = safeSlides.length + idx + 1;
            return {
              id: `slide-${Date.now()}-${idx}`,
              imageUrl: url,
              headerTitle: `LOOKBOOK ARCHIVE // SERIES 0${num}`,
              headerBadge: "",
              showPins: false,
              pins: [] as HeroPin[],
            };
          }),
        ];
        onChange(nextSlides);
        setSelectedSlideIdx(safeSlides.length);
        setSelectedPinIdx(0);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleReplaceCurrentPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    onError(null);
    try {
      const url = await uploadHeroAsset(file);
      if (url) {
        updateCurrentSlide({ imageUrl: url });
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function updateCurrentSlide(patch: Partial<HeroSlide>) {
    const next = safeSlides.map((sl, i) =>
      i === slideIdx ? { ...sl, ...patch } : sl,
    );
    onChange(next);
  }

  function moveSlide(delta: number) {
    const target = slideIdx + delta;
    if (target < 0 || target >= safeSlides.length) return;
    const next = [...safeSlides];
    const [item] = next.splice(slideIdx, 1);
    next.splice(target, 0, item);
    onChange(next);
    setSelectedSlideIdx(target);
  }

  function removeCurrentSlide() {
    if (safeSlides.length <= 1) return;
    const next = safeSlides.filter((_, i) => i !== slideIdx);
    onChange(next);
    setSelectedSlideIdx(Math.max(0, slideIdx - 1));
    setSelectedPinIdx(0);
  }

  function togglePins(enabled: boolean) {
    if (enabled && current.pins.length === 0) {
      updateCurrentSlide({
        showPins: true,
        pins: [
          {
            id: `pin-${Date.now()}`,
            shortTab: "Frame Detail",
            label: "Sculpted Bridge & Frame",
            loupeTag: "OPTICAL // TI-6AL-4V",
            detail: "Hand-finished silhouette calibrated for all-day balance.",
            x: 50,
            y: 45,
          },
        ],
      });
      setSelectedPinIdx(0);
      return;
    }
    updateCurrentSlide({ showPins: enabled });
  }

  function addPin() {
    if (current.pins.length >= MAX_PINS) return;
    const n = current.pins.length + 1;
    const nextPin: HeroPin = {
      id: `pin-${Date.now()}-${n}`,
      shortTab: `Feature ${n}`,
      label: `Detail ${n}`,
      loupeTag: `PIN 0${n}`,
      detail: "Describe this frame material, hinge, or lens coating.",
      x: Math.min(82, 28 + n * 12),
      y: 44,
    };
    const nextPins = [...current.pins, nextPin];
    updateCurrentSlide({ showPins: true, pins: nextPins });
    setSelectedPinIdx(nextPins.length - 1);
  }

  function updateActivePin(patch: Partial<HeroPin>) {
    if (!activePin) return;
    const nextPins = current.pins.map((p, i) =>
      i === pinIdx ? { ...p, ...patch } : p,
    );
    updateCurrentSlide({ pins: nextPins });
  }

  function removeActivePin() {
    if (!activePin) return;
    const nextPins = current.pins.filter((_, i) => i !== pinIdx);
    updateCurrentSlide({ pins: nextPins });
    setSelectedPinIdx(Math.max(0, pinIdx - 1));
  }

  function handleCanvasClick(e: MouseEvent<HTMLDivElement>) {
    if (!current.showPins || !activePin) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const x = Math.round(Math.max(5, Math.min(95, rawX)));
    const y = Math.round(Math.max(5, Math.min(95, rawY)));
    updateActivePin({ x, y });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg text-foreground">
            Hero Lookbook Carousel ({safeSlides.length}/{MAX_SLIDES} Slides)
          </h2>
          <p className="mt-1 text-xs text-foreground/65">
            Add multiple lookbook images, reorder them, and click anywhere on each photo to place optional callout pins.
          </p>
        </div>

        {safeSlides.length < MAX_SLIDES ? (
          <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-90">
            <span>
              {uploading ? "Uploading…" : "+ Add Slide Photo(s)"}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleAddSlides}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        ) : null}
      </div>

      {/* Slide Strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {safeSlides.map((sl, idx) => {
          const active = idx === slideIdx;
          return (
            <button
              key={sl.id}
              type="button"
              onClick={() => {
                setSelectedSlideIdx(idx);
                setSelectedPinIdx(0);
              }}
              className={`group relative shrink-0 overflow-hidden rounded-xl border-2 text-left transition ${
                active
                  ? "border-accent shadow-md"
                  : "border-foreground/15 opacity-75 hover:opacity-100"
              }`}
            >
              <div className="relative h-16 w-24 bg-[#15181E]">
                <ProductImage
                  src={sl.imageUrl}
                  alt={`Slide ${idx + 1}`}
                  fill
                  sizes="96px"
                  className="object-cover"
                />
              </div>
              <div className="flex items-center justify-between bg-background px-2 py-1 font-mono text-[10px]">
                <span className="font-bold">#{idx + 1}</span>
                <span className="text-foreground/60">
                  {sl.showPins ? `${sl.pins.length} pins` : "Clean"}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Slide Editor */}
      <div className="space-y-4 rounded-xl border border-foreground/15 bg-background/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold uppercase text-foreground">
            Editing Slide #{slideIdx + 1}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="cursor-pointer rounded-lg border border-foreground/20 bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent">
              <span>{uploading ? "Uploading…" : "Replace Photo"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleReplaceCurrentPhoto}
                disabled={uploading}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => moveSlide(-1)}
              disabled={slideIdx === 0}
              className="rounded-lg border border-foreground/20 px-2 py-1 text-xs disabled:opacity-35"
              title="Move slide left"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => moveSlide(1)}
              disabled={slideIdx === safeSlides.length - 1}
              className="rounded-lg border border-foreground/20 px-2 py-1 text-xs disabled:opacity-35"
              title="Move slide right"
            >
              →
            </button>
            <button
              type="button"
              onClick={removeCurrentSlide}
              disabled={safeSlides.length <= 1}
              className="rounded-lg border border-red-500/35 px-2.5 py-1 text-xs text-red-600 hover:bg-red-500/10 disabled:opacity-35"
            >
              Delete Slide
            </button>
          </div>
        </div>

        {/* Interactive Click-to-Place Canvas */}
        <div className="space-y-1.5">
          <div
            onClick={handleCanvasClick}
            className={`relative h-64 sm:h-72 w-full overflow-hidden rounded-xl border border-foreground/20 bg-[#15181E] select-none ${
              current.showPins && activePin ? "cursor-crosshair" : "cursor-default"
            }`}
          >
            <ProductImage
              src={current.imageUrl}
              alt={`Slide ${slideIdx + 1} preview`}
              fill
              sizes="(max-width: 1024px) 100vw, 600px"
              className="object-cover object-center"
            />
            {current.showPins
              ? current.pins.map((pin, idx) => {
                  const isSel = idx === pinIdx;
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedPinIdx(idx);
                      }}
                      style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                      className={`absolute z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border font-mono text-[10px] font-bold transition ${
                        isSel
                          ? "scale-125 border-[#7EC0FF] bg-[#5AA2E6] text-[#15181E] shadow-[0_0_16px_rgba(90,162,230,0.9)]"
                          : "border-white bg-[#15181E]/85 text-white"
                      }`}
                    >
                      0{idx + 1}
                    </button>
                  );
                })
              : null}
          </div>
          {current.showPins && activePin ? (
            <p className="font-mono text-[10.5px] text-accent">
              Click anywhere on the photo above to position Pin 0{pinIdx + 1} ({activePin.shortTab || activePin.label}) — currently at X: {activePin.x}%, Y: {activePin.y}%
            </p>
          ) : null}
        </div>

        {/* Header Bar Labels */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>
            Card Top-Left Label
            <input
              type="text"
              value={current.headerTitle}
              onChange={(e) =>
                updateCurrentSlide({ headerTitle: e.target.value })
              }
              placeholder="LOOKBOOK ARCHIVE // SERIES 04"
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            Card Top-Right Badge (optional)
            <input
              type="text"
              value={current.headerBadge}
              onChange={(e) =>
                updateCurrentSlide({ headerBadge: e.target.value })
              }
              placeholder="SAPPHIRE AR"
              className={inputClass}
            />
          </label>
        </div>

        {/* Anatomy Pins Toggle & Editor */}
        <div className="border-t border-foreground/10 pt-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-foreground">
                Show Interactive Anatomy Pins (01, 02, 03…) on this slide
              </p>
              <p className="text-[11px] text-foreground/60">
                Turn off for a clean lookbook photo with no overlay pins or bottom box.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Show anatomy pins on this slide"
              checked={current.showPins}
              onChange={(e) => togglePins(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-blue-600"
            />
          </div>

          {current.showPins ? (
            <div className="mt-3 space-y-3 rounded-lg border border-foreground/15 bg-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {current.pins.map((pin, idx) => (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={() => setSelectedPinIdx(idx)}
                      className={`rounded-full px-2.5 py-1 font-mono text-[10.5px] font-semibold transition ${
                        idx === pinIdx
                          ? "bg-accent text-white"
                          : "border border-foreground/20 bg-background text-foreground"
                      }`}
                    >
                      0{idx + 1} · {pin.shortTab || "Pin"}
                    </button>
                  ))}
                </div>
                {current.pins.length < MAX_PINS ? (
                  <button
                    type="button"
                    onClick={addPin}
                    className="rounded-lg border border-accent px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent/10"
                  >
                    + Add Pin ({current.pins.length}/{MAX_PINS})
                  </button>
                ) : null}
              </div>

              {activePin ? (
                <div className="space-y-2.5 pt-1">
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <label className={labelClass}>
                      Tab Pill Name
                      <input
                        type="text"
                        value={activePin.shortTab}
                        onChange={(e) =>
                          updateActivePin({ shortTab: e.target.value })
                        }
                        className={inputClass}
                      />
                    </label>
                    <label className={labelClass}>
                      Inspector Title
                      <input
                        type="text"
                        value={activePin.label}
                        onChange={(e) =>
                          updateActivePin({ label: e.target.value })
                        }
                        className={inputClass}
                      />
                    </label>
                    <label className={labelClass}>
                      Loupe Circle Tag
                      <input
                        type="text"
                        value={activePin.loupeTag}
                        onChange={(e) =>
                          updateActivePin({ loupeTag: e.target.value })
                        }
                        className={inputClass}
                      />
                    </label>
                  </div>
                  <label className={labelClass}>
                    Description
                    <textarea
                      rows={2}
                      value={activePin.detail}
                      onChange={(e) =>
                        updateActivePin({ detail: e.target.value })
                      }
                      className={inputClass}
                    />
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={removeActivePin}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove Pin 0{pinIdx + 1}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
