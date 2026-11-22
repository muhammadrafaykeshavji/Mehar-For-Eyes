import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type LensTint = "original" | "bluecut" | "transitions" | "polarized";

const TINTS: Record<LensTint, { color: [number, number, number]; alpha: number }> = {
  original: { color: [1, 1, 1], alpha: 0 },
  bluecut: { color: [0.2, 0.45, 0.9], alpha: 0.3 },
  transitions: { color: [0.07, 0.06, 0.05], alpha: 0.72 },
  polarized: { color: [0.02, 0.1, 0.07], alpha: 0.78 },
};

export interface PreparedGlasses {
  /** Origin = lens-centre of the frame, front surface at z=0, front faces +Z, width = 1 unit. */
  group: THREE.Group;
  /** Depth of the temples behind the front surface, in the same unit-width space. */
  depth: number;
  setTint(tint: LensTint): void;
  dispose(): void;
}

/**
 * Loads a generated GLB and normalises it for try-on:
 *  - rotates it so the front faces +Z (yawTurns = admin-chosen quarter turns),
 *  - removes the display pedestal that product photos usually include,
 *  - centres it and scales it to unit width,
 *  - makes light/clear areas see-through so the lenses show the eyes.
 */
export async function loadGlasses(url: string, yawTurns: number): Promise<PreparedGlasses> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene;
  root.updateMatrixWorld(true);

  const sources: { geo: THREE.BufferGeometry; map: THREE.Texture | null }[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    if (!geo.index) {
      const n = geo.getAttribute("position").count;
      geo.setIndex(Array.from({ length: n }, (_, i) => i));
    }
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    sources.push({ geo, map: mat?.map ?? null });
  });
  if (sources.length === 0) throw new Error("Model has no meshes");

  removePedestal(sources.map((s) => s.geo));

  // Turn the frame so its front faces +Z (auto), then apply the admin's quarter turns.
  const geos = sources.map((s) => s.geo);
  const turn = alignFrontToZ(geos) + yawTurns * (Math.PI / 2);
  const rot = new THREE.Matrix4().makeRotationY(turn);
  for (const g of geos) g.applyMatrix4(rot);

  const box = new THREE.Box3();
  for (const s of sources) {
    // Only vertices still referenced by the index (the pedestal's are orphaned).
    const p = s.geo.getAttribute("position");
    const idx = s.geo.index!;
    for (let i = 0; i < idx.count; i++) {
      box.expandByPoint(new THREE.Vector3(p.getX(idx.getX(i)), p.getY(idx.getX(i)), p.getZ(idx.getX(i))));
    }
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const unit = 1 / Math.max(size.x, 1e-6);

  const uniforms = {
    uTint: { value: new THREE.Color(1, 1, 1) },
    uTintAlpha: { value: 0 },
  };

  const group = new THREE.Group();
  const materials: THREE.Material[] = [];
  for (const s of sources) {
    const mat = new THREE.MeshStandardMaterial({
      map: s.map,
      roughness: 0.42,
      metalness: 0.12,
      transparent: true,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTint = uniforms.uTint;
      shader.uniforms.uTintAlpha = uniforms.uTintAlpha;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 uTint;\nuniform float uTintAlpha;",
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          float gLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          float gSat = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b)
                     - min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b);
          float gSolid = max(1.0 - smoothstep(0.18, 0.36, gLuma), smoothstep(0.1, 0.22, gSat));
          float gLens = 1.0 - gSolid;
          diffuseColor.rgb = mix(diffuseColor.rgb, uTint, gLens * step(0.001, uTintAlpha));
          diffuseColor.a *= max(gSolid, gLens * uTintAlpha);`,
        );
    };
    mat.customProgramCacheKey = () => "glasses-lens-key";
    materials.push(mat);

    const mesh = new THREE.Mesh(s.geo, mat);
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // Normalise: centre x/y, put the front-most surface at z=0, unit width.
  const holder = new THREE.Group();
  group.position.set(-center.x, -center.y, -box.max.z);
  holder.add(group);
  holder.scale.setScalar(unit);
  const outer = new THREE.Group();
  outer.add(holder);

  return {
    group: outer,
    depth: (box.max.z - box.min.z) * unit,
    setTint(tint) {
      const t = TINTS[tint];
      uniforms.uTint.value.setRGB(t.color[0], t.color[1], t.color[2]);
      uniforms.uTintAlpha.value = t.alpha;
    },
    dispose() {
      for (const s of sources) s.geo.dispose();
      for (const m of materials) m.dispose();
      for (const s of sources) s.map?.dispose();
    },
  };
}

/**
 * Generated models are posed like the source photo (a 3/4 view), so the frame's
 * front is not axis-aligned. The frame front (rims + lenses) is the biggest
 * flat area, so its normal is the dominant horizontal normal direction.
 * Returns the Y rotation that makes it face +Z, with the denser (rim) side forward.
 */
function alignFrontToZ(geos: THREE.BufferGeometry[]): number {
  const BINS = 72; // 2.5 degrees over [0, 180)
  const hist = new Float64Array(BINS);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();

  for (const g of geos) {
    const p = g.getAttribute("position");
    const idx = g.index!;
    for (let t = 0; t < idx.count; t += 3) {
      a.fromBufferAttribute(p, idx.getX(t));
      b.fromBufferAttribute(p, idx.getX(t + 1));
      c.fromBufferAttribute(p, idx.getX(t + 2));
      n.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a));
      const area = n.length() * 0.5;
      if (area === 0) continue;
      n.normalize();
      const h = Math.hypot(n.x, n.z);
      if (h < 0.6) continue; // mostly up/down facing: not a front or side surface
      let ang = Math.atan2(n.x, n.z); // (-pi, pi]
      if (ang < 0) ang += Math.PI;
      if (ang >= Math.PI) ang -= Math.PI;
      hist[Math.min(BINS - 1, Math.floor((ang / Math.PI) * BINS))] += area * h;
    }
  }

  let peak = 0;
  let peakVal = -1;
  for (let i = 0; i < BINS; i++) {
    let s = 0;
    for (let k = -3; k <= 3; k++) s += hist[(i + k + BINS) % BINS] * (4 - Math.abs(k));
    if (s > peakVal) {
      peakVal = s;
      peak = i;
    }
  }
  const alpha = ((peak + 0.5) / BINS) * Math.PI;

  // The peak is either the front or the arm sides (90 degrees apart), and the frame may be
  // backwards. Try all four: the right one has the dense rim/lens mass at the front (+Z),
  // while the wrong ones only show thin arm tips there.
  const v = new THREE.Vector3();
  let bestTurn = -alpha;
  let bestScore = -1;
  for (let k = 0; k < 4; k++) {
    const turn = -alpha + (k * Math.PI) / 2;
    const rot = new THREE.Matrix4().makeRotationY(turn);
    const zs: number[] = [];
    for (const g of geos) {
      const p = g.getAttribute("position");
      const idx = g.index!;
      for (let i = 0; i < idx.count; i++) {
        v.fromBufferAttribute(p, idx.getX(i)).applyMatrix4(rot);
        zs.push(v.z);
      }
    }
    let zMin = Infinity;
    let zMax = -Infinity;
    for (const z of zs) {
      zMin = Math.min(zMin, z);
      zMax = Math.max(zMax, z);
    }
    const cut = zMax - (zMax - zMin) * 0.18;
    let front = 0;
    for (const z of zs) if (z > cut) front++;
    const score = front / zs.length;
    if (score > bestScore) {
      bestScore = score;
      bestTurn = turn;
    }
  }
  return bestTurn;
}

/**
 * Product photos stand the glasses on a round pedestal and the AI keeps it.
 * The pedestal's flat top is by far the largest upward-facing surface, so find it
 * and drop every triangle below it. Models without such a surface are left alone.
 */
function removePedestal(geos: THREE.BufferGeometry[]): void {
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();

  let minY = Infinity;
  let maxY = -Infinity;
  let totalArea = 0;
  for (const g of geos) {
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      minY = Math.min(minY, p.getY(i));
      maxY = Math.max(maxY, p.getY(i));
    }
  }
  const height = maxY - minY;
  if (!(height > 0)) return;
  const BINS = 200;
  const binSize = height / BINS;
  const flat = new Float64Array(BINS);

  for (const g of geos) {
    const p = g.getAttribute("position");
    const idx = g.index!;
    for (let t = 0; t < idx.count; t += 3) {
      a.fromBufferAttribute(p, idx.getX(t));
      b.fromBufferAttribute(p, idx.getX(t + 1));
      c.fromBufferAttribute(p, idx.getX(t + 2));
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      n.crossVectors(ab, ac);
      const area = n.length() * 0.5;
      totalArea += area;
      if (area === 0) continue;
      n.normalize();
      if (Math.abs(n.y) > 0.9) {
        const y = (a.y + b.y + c.y) / 3;
        const bin = Math.min(BINS - 1, Math.floor((y - minY) / binSize));
        flat[bin] += area;
      }
    }
  }

  const slabs = new Float64Array(BINS);
  let maxSlab = 0;
  for (let i = 0; i < BINS; i++) {
    slabs[i] = flat[i] + (flat[i - 1] ?? 0) + (flat[i + 1] ?? 0) + (flat[i - 2] ?? 0) + (flat[i + 2] ?? 0);
    maxSlab = Math.max(maxSlab, slabs[i]);
  }
  if (maxSlab < totalArea * 0.06) return; // no pedestal-like surface

  // The pedestal's top is the HIGHEST big flat slab (its flat bottom sits lower).
  let best = 0;
  for (let i = 0; i < BINS; i++) if (slabs[i] >= maxSlab * 0.5) best = i;

  const cutY = minY + (best + 3.5) * binSize;
  for (const g of geos) {
    const p = g.getAttribute("position");
    const idx = g.index!;
    const kept: number[] = [];
    for (let t = 0; t < idx.count; t += 3) {
      const i0 = idx.getX(t);
      const i1 = idx.getX(t + 1);
      const i2 = idx.getX(t + 2);
      const y = (p.getY(i0) + p.getY(i1) + p.getY(i2)) / 3;
      if (y >= cutY) kept.push(i0, i1, i2);
    }
    g.setIndex(kept);
  }
}
