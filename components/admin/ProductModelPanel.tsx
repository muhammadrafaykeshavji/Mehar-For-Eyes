"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { loadGlasses } from "@/lib/tryon/glasses";

type ModelStatus = {
  enabled: boolean;
  featureEnabled?: boolean;
  status: "none" | "pending" | "ready" | "failed";
  url?: string;
  yaw: number;
  error?: string;
  updatedAt?: string;
};

function ModelPreview({ url, yaw }: { url: string; yaw: number }) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let raf = 0;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(host.clientWidth || 320, host.clientHeight || 200);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.5));
    const dl = new THREE.DirectionalLight(0xffffff, 1.8);
    dl.position.set(1, 2, 3);
    scene.add(dl);

    const camera = new THREE.PerspectiveCamera(
      34,
      (host.clientWidth || 320) / (host.clientHeight || 200),
      0.1,
      20,
    );
    camera.position.set(0, 0.12, 1.9);
    camera.lookAt(0, 0, -0.2);

    const pivot = new THREE.Group();
    scene.add(pivot);

    let disposeGlasses: (() => void) | null = null;
    loadGlasses(url, yaw)
      .then((g) => {
        if (disposed) {
          g.dispose();
          return;
        }
        g.setTint("original");
        g.group.position.z = g.depth * 0.45;
        pivot.add(g.group);
        disposeGlasses = () => g.dispose();
      })
      .catch(() => {
        // ignore transient preview error
      });

    const t0 = performance.now();
    const tick = () => {
      if (disposed) return;
      const elapsed = (performance.now() - t0) * 0.001;
      // Gently oscillate +/- 28 deg so the admin sees both front and temple depth.
      pivot.rotation.y = Math.sin(elapsed * 0.9) * 0.48;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      disposeGlasses?.();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [url, yaw]);

  return (
    <div
      ref={hostRef}
      className="h-52 w-full overflow-hidden rounded-lg border border-foreground/15 bg-[#15181E]"
    />
  );
}

export function ProductModelPanel({
  productId,
  hasPhotos,
}: {
  productId: string;
  hasPhotos: boolean;
}) {
  const [data, setData] = useState<ModelStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/model`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as ModelStatus;
      setData(json);
    } catch {
      // ignore polling network hiccups
    }
  }, [productId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/products/${encodeURIComponent(productId)}/model`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((res) => (res.ok ? (res.json() as Promise<ModelStatus>) : null))
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => {
        // ignore transient load failure
      });
    return () => {
      active = false;
    };
  }, [productId]);

  useEffect(() => {
    if (data?.status !== "pending") return;
    const id = setInterval(() => {
      void fetchStatus();
    }, 3000);
    return () => clearInterval(id);
  }, [data?.status, fetchStatus]);

  async function startGenerate() {
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/model`, {
        method: "POST",
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrMsg(json.error || "Could not start 3D model generation.");
        return;
      }
      setData(json as ModelStatus);
    } catch {
      setErrMsg("Could not reach the backend server.");
    } finally {
      setBusy(false);
    }
  }

  async function rotateQuarter() {
    if (!data) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const nextYaw = (data.yaw + 1) % 4;
      const res = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/model`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ yaw: nextYaw }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrMsg(json.error || "Could not update orientation.");
        return;
      }
      setData(json as ModelStatus);
    } catch {
      setErrMsg("Could not reach the backend server.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteModel() {
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/model`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        setErrMsg("Could not delete 3D model.");
        return;
      }
      await fetchStatus();
    } catch {
      setErrMsg("Could not reach the backend server.");
    } finally {
      setBusy(false);
    }
  }

  if (!data || data.featureEnabled === false) {
    return null;
  }

  return (
    <section className="border border-foreground/15 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg text-foreground">
            3D Try-On Model (AI)
          </h2>
          <p className="mt-0.5 text-xs text-foreground/65">
            Generates a 3D <code>.glb</code> model from the first product photo for live face tracking.
          </p>
        </div>

        {data?.status === "pending" ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 font-mono text-xs text-accent">
            <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
            Generating (~30–90s)…
          </span>
        ) : data?.status === "ready" ? (
          <span className="rounded-full border border-emerald-600/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-700">
            Ready for 3D Try-On
          </span>
        ) : null}
      </div>

      {errMsg ? (
        <p className="mt-3 rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600">
          {errMsg}
        </p>
      ) : null}

      {data && !data.enabled ? (
        <p className="mt-3 text-xs text-foreground/65">
          AI 3D generation is currently disabled on the server (<code>MODEL_PROVIDER=off</code>).
        </p>
      ) : null}

      {data?.status === "failed" && data.error ? (
        <p className="mt-3 rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600">
          Generation failed: {data.error}
        </p>
      ) : null}

      {data?.status === "ready" && data.url ? (
        <div className="mt-4 space-y-3">
          <ModelPreview url={data.url} yaw={data.yaw} />
          <p className="text-xs text-foreground/65">
            Make sure the lenses face forward in the preview. Use Rotate 90° if the frame is sideways or backwards.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={rotateQuarter}
              className="border border-foreground/25 bg-background px-3 py-2 text-xs font-medium text-foreground hover:border-accent disabled:opacity-50"
            >
              Rotate Front 90° ({data.yaw * 90}°)
            </button>
            <button
              type="button"
              disabled={busy || !hasPhotos}
              onClick={startGenerate}
              className="border border-accent bg-accent px-3 py-2 text-xs font-medium text-background hover:opacity-90 disabled:opacity-50"
            >
              Regenerate 3D Model
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={deleteModel}
              className="border border-red-500/35 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-50"
            >
              Delete 3D Model
            </button>
          </div>
        </div>
      ) : data?.status !== "pending" ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy || !hasPhotos || data?.enabled === false}
            onClick={startGenerate}
            className="inline-flex min-h-10 items-center justify-center border border-accent bg-accent px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {data?.status === "failed" ? "Retry 3D Generation" : "Generate 3D Model"}
          </button>
          {!hasPhotos ? (
            <span className="text-xs text-foreground/60">
              Upload and save at least one photo first.
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
