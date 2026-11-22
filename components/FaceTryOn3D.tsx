"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { loadGlasses, type LensTint } from "@/lib/tryon/glasses";

export type TryOnState = "loading" | "ready" | "no-face" | "error";

type Props = {
  modelUrl: string;
  /** Quarter turns chosen by the admin to make the model face the camera. */
  yaw: number;
  mode: "camera" | "image";
  imageSrc?: string;
  tint: LensTint;
  /** Frame size multiplier in percent (100 = fitted to face width). */
  scale: number;
  /** Vertical nudge in percent of face width (positive = up). */
  lift: number;
  /** Extra roll in degrees. */
  roll: number;
  onState?: (state: TryOnState, message?: string) => void;
};

// Face-mesh landmark indices (MediaPipe canonical face).
const L_CHEEK = 234;
const R_CHEEK = 454;
const FOREHEAD = 10;
const CHIN = 152;
const EYE_CORNERS = [33, 133, 362, 263];

export default function FaceTryOn3D(props: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  // Live-tunable values are read every frame so sliders never rebuild the scene.
  const live = useRef({ scale: props.scale, lift: props.lift, roll: props.roll, tint: props.tint });
  const onStateRef = useRef(props.onState);

  useEffect(() => {
    live.current = { scale: props.scale, lift: props.lift, roll: props.roll, tint: props.tint };
    onStateRef.current = props.onState;
  });

  const { modelUrl, yaw, mode, imageSrc } = props;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    const cleanups: (() => void)[] = [];
    const emit = (s: TryOnState, m?: string) => onStateRef.current?.(s, m);
    emit("loading");

    (async () => {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      host.appendChild(renderer.domElement);
      cleanups.push(() => {
        renderer.dispose();
        renderer.domElement.remove();
      });

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.4));
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(0.4, 0.8, 1);
      scene.add(key);

      // ---- media source (selfie camera or still image) ----
      let video: HTMLVideoElement | null = null;
      let stillImg: HTMLImageElement | null = null;
      let texture: THREE.Texture;
      let mediaW = 0;
      let mediaH = 0;

      if (mode === "camera") {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera is not available in this browser.");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (disposed) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cleanups.push(() => stream.getTracks().forEach((t) => t.stop()));
        video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        await video.play();
        mediaW = video.videoWidth || 1280;
        mediaH = video.videoHeight || 720;
        texture = new THREE.VideoTexture(video);
      } else {
        if (!imageSrc) throw new Error("No photo selected.");
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const i = new Image();
          i.crossOrigin = "anonymous";
          i.onload = () => resolve(i);
          i.onerror = () => reject(new Error("Could not load the photo."));
          i.src = imageSrc;
        });
        mediaW = img.naturalWidth;
        mediaH = img.naturalHeight;
        texture = new THREE.Texture(img);
        texture.needsUpdate = true;
        stillImg = img;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      cleanups.push(() => texture.dispose());
      const mirror = mode === "camera";

      // Scene units = media pixels, so landmarks map 1:1 onto the picture.
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: texture, depthWrite: false, toneMapped: false }),
      );
      plane.scale.set(mirror ? -mediaW : mediaW, mediaH, 1);
      plane.position.z = -mediaW * 2;
      plane.renderOrder = 0;
      scene.add(plane);

      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, mediaW * 8);
      camera.position.z = mediaW * 3;

      const fit = () => {
        const w = host.clientWidth || 1;
        const h = host.clientHeight || 1;
        renderer.setSize(w, h, false);
        // object-cover behaviour
        const s = Math.max(w / mediaW, h / mediaH);
        const halfW = w / (2 * s);
        const halfH = h / (2 * s);
        camera.left = -halfW;
        camera.right = halfW;
        camera.top = halfH;
        camera.bottom = -halfH;
        camera.updateProjectionMatrix();
      };
      fit();
      const ro = new ResizeObserver(fit);
      ro.observe(host);
      cleanups.push(() => ro.disconnect());

      // ---- 3D frame + invisible head occluder ----
      const glasses = await loadGlasses(modelUrl, yaw);
      if (disposed) {
        glasses.dispose();
        return;
      }
      cleanups.push(() => glasses.dispose());
      const rig = new THREE.Group();
      rig.add(glasses.group);
      rig.renderOrder = 2;
      rig.visible = false;
      scene.add(rig);

      const occluder = new THREE.Mesh(
        new THREE.SphereGeometry(1, 32, 24),
        new THREE.MeshBasicMaterial({ colorWrite: false }),
      );
      occluder.renderOrder = 1;
      occluder.visible = false;
      scene.add(occluder);

      // ---- face tracking ----
      const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      const make = async (delegate: "GPU" | "CPU") =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task", delegate },
          runningMode: mode === "camera" ? "VIDEO" : "IMAGE",
          numFaces: 1,
        });
      let landmarker: FaceLandmarker;
      try {
        landmarker = await make("GPU");
      } catch {
        landmarker = await make("CPU");
      }
      if (disposed) {
        landmarker.close();
        return;
      }
      cleanups.push(() => landmarker.close());

      // ---- per-frame pose solve ----
      const v = (lm: { x: number; y: number; z: number }) =>
        new THREE.Vector3(
          (mirror ? 0.5 - lm.x : lm.x - 0.5) * mediaW,
          (0.5 - lm.y) * mediaH,
          -lm.z * mediaW,
        );
      const targetPos = new THREE.Vector3();
      const targetQuat = new THREE.Quaternion();
      let targetScale = 1;
      let haveTarget = false;
      let missing = 0;
      let seen = false;

      const solve = (lms: { x: number; y: number; z: number }[]) => {
        const a = v(lms[L_CHEEK]);
        const b = v(lms[R_CHEEK]);
        const left = a.x <= b.x ? a : b;
        const right = a.x <= b.x ? b : a;
        const faceW = left.distanceTo(right);

        const X = right.clone().sub(left).normalize();
        const upGuess = v(lms[FOREHEAD]).sub(v(lms[CHIN])).normalize();
        const Z = new THREE.Vector3().crossVectors(X, upGuess).normalize();
        const Y = new THREE.Vector3().crossVectors(Z, X).normalize();
        X.crossVectors(Y, Z).normalize();

        const rot = new THREE.Matrix4().makeBasis(X, Y, Z);
        const q = new THREE.Quaternion().setFromRotationMatrix(rot);
        const l = live.current;
        if (l.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(-l.roll)));

        const eye = new THREE.Vector3();
        for (const i of EYE_CORNERS) eye.add(v(lms[i]));
        eye.multiplyScalar(1 / EYE_CORNERS.length);

        const pos = eye
          .clone()
          .addScaledVector(Z, faceW * 0.07)
          .addScaledVector(Y, faceW * (l.lift / 100) * 0.8);

        targetPos.copy(pos);
        targetQuat.copy(q);
        targetScale = faceW * 1.08 * (l.scale / 100);
        haveTarget = true;

        // head occluder (ellipsoid behind the eye line)
        occluder.position.copy(eye).addScaledVector(Z, -faceW * 0.52);
        occluder.quaternion.copy(q);
        occluder.scale.set(faceW * 0.46, faceW * 0.8, faceW * 0.49);
        occluder.visible = true;
      };

      const detect = (): boolean => {
        try {
          if (mode === "camera" && video) {
            const res = landmarker.detectForVideo(video, performance.now());
            const lms = res.faceLandmarks?.[0];
            if (lms) {
              solve(lms);
              return true;
            }
          } else if (stillImg) {
            const res = landmarker.detect(stillImg);
            const lms = res.faceLandmarks?.[0];
            if (lms) {
              solve(lms);
              return true;
            }
          }
        } catch {
          // transient detector errors are ignored frame-to-frame
        }
        return false;
      };

      emit("ready");
      let lastVideoTime = -1;
      let raf = 0;
      let lastTint: LensTint | null = null;

      const tick = () => {
        if (disposed) return;
        const l = live.current;
        if (l.tint !== lastTint) {
          glasses.setTint(l.tint);
          lastTint = l.tint;
        }

        let found = false;
        if (mode === "camera" && video) {
          if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            found = detect();
            if (found) missing = 0;
            else missing++;
          } else {
            found = missing === 0;
          }
        } else {
          // still photo: re-solve each frame so sliders apply instantly
          found = detect();
        }

        if (found && !seen) {
          seen = true;
          emit("ready");
        }
        if (!found && missing > 10) {
          rig.visible = false;
          occluder.visible = false;
          if (seen) {
            seen = false;
            emit("no-face");
          } else if (mode === "image") {
            emit("no-face");
          }
        }

        if (haveTarget && (found || missing <= 10)) {
          if (!rig.visible) {
            rig.position.copy(targetPos);
            rig.quaternion.copy(targetQuat);
            rig.scale.setScalar(targetScale);
          } else {
            const k = mode === "camera" ? 0.55 : 1;
            rig.position.lerp(targetPos, k);
            rig.quaternion.slerp(targetQuat, k);
            rig.scale.setScalar(THREE.MathUtils.lerp(rig.scale.x, targetScale, k));
          }
          rig.visible = true;
        }

        renderer.render(scene, camera);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      cleanups.push(() => cancelAnimationFrame(raf));
    })().catch((err: unknown) => {
      if (disposed) return;
      const msg = err instanceof Error ? err.message : "3D try-on failed to start.";
      const friendly =
        err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "NotFoundError")
          ? "Camera permission was blocked or no webcam was found."
          : msg;
      emit("error", friendly);
    });

    return () => {
      disposed = true;
      for (const c of cleanups.reverse()) {
        try {
          c();
        } catch {
          // ignore teardown errors
        }
      }
    };
  }, [modelUrl, yaw, mode, imageSrc]);

  return <div ref={hostRef} className="absolute inset-0" />;
}
