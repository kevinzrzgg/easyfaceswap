// The face swap, run in the visitor's browser. Nothing here touches the network
// except the first load of the face-landmark model, which comes from this site.
//
// How a result is made: the MediaPipe Face Landmarker finds the 468 landmarks
// of each face in both photos. The chosen target face is triangulated
// (Delaunay), each triangle is filled from the matching triangle of the
// replacement face, the pasted skin takes the target photo's low-frequency
// shading (light, shadow, grain), and its edge is feathered into the skin
// around it.

import { FaceLandmarker, FilesetResolver, type FaceLandmarkerResult } from "@mediapipe/tasks-vision";
import Delaunay from "delaunator";

export type DetectedFace = { index: number; box: { x: number; y: number; w: number; h: number }; area: number };
export type LandmarkedImage = { canvas: HTMLCanvasElement; width: number; height: number; faces: Array<Array<{ x: number; y: number }>>; fallback: boolean };

export const FREE_LIMIT = 30;
export const WORK_SIDE = 1280;
export const EXPORT_SIDE = 1024;
const MODEL_PATH = "/mediapipe/face_landmarker.task";
const WASM_PATH = "/mediapipe/wasm";
const MAX_FILE = 25 * 1024 * 1024;

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

function base(): string {
  const p = process.env.NEXT_PUBLIC_BASE_PATH || "";
  return p.replace(/\/$/, "");
}

export const modelUrl = (): string => base() + MODEL_PATH;

/** The landmarker is made once per page and shared by every swap. */
export function getLandmarker(onProgress?: (loaded: number, total: number) => void): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      // Fetch the model by hand so the first load can show its size, then hand
      // the bytes to the library: no second download, and a failure is ours to report.
      const res = await fetch(modelUrl());
      if (!res.ok || !res.body) throw new Error("model");
      const total = Number(res.headers.get("content-length")) || 0;
      const reader = res.body.getReader();
      const parts: Uint8Array[] = [];
      let loaded = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        loaded += value.length;
        onProgress?.(loaded, total);
      }
      const joined = new Uint8Array(loaded);
      let at = 0;
      for (const part of parts) { joined.set(part, at); at += part.length; }
      const fileset = await FilesetResolver.forVisionTasks(base() + WASM_PATH);
      return FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: joined, delegate: "GPU" },
        runningMode: "IMAGE",
        numFaces: 12,
        minFaceDetectionConfidence: 0.35,
        minFacePresenceConfidence: 0.35,
        minTrackingConfidence: 0.35,
      });
    })().catch((err) => {
      landmarkerPromise = null;
      if (String(err).toLowerCase().includes("gpu")) {
        landmarkerPromise = FaceLandmarker.createFromOptions(
          { wasmLoaderPath: base() + WASM_PATH, wasmBinaryPath: base() + WASM_PATH + "/vision_wasm_internal.wasm" },
          {
            baseOptions: { modelAssetPath: modelUrl(), delegate: "CPU" },
            runningMode: "IMAGE", numFaces: 12,
            minFaceDetectionConfidence: 0.35, minFacePresenceConfidence: 0.35, minTrackingConfidence: 0.35,
          },
        );
        return landmarkerPromise;
      }
      throw err;
    });
  }
  return landmarkerPromise;
}

export function readAsImageSource(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (!/^image\/(jpeg|png|webp|bmp|avif)$/.test(file.type) && !/\.(jpe?g|png|webp|bmp|avif)$/i.test(file.name)) {
    return Promise.reject(new Error("type"));
  }
  if (file.size > MAX_FILE) return Promise.reject(new Error("too_large"));
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => fallbackImage(file));
  }
  return fallbackImage(file);
}

function fallbackImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("read")); };
    img.src = url;
  });
}

/** Draw a source at most `maxSide` long on its longest side, as a canvas. */
export function toCanvas(src: ImageBitmap | HTMLImageElement, maxSide = WORK_SIDE): HTMLCanvasElement {
  const w = src.width, h = src.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("read");
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function findFaces(landmarker: FaceLandmarker, canvas: HTMLCanvasElement): Promise<LandmarkedImage> {
  // Small faces (a group photo, a full-body shot) are found far more reliably on an
  // enlarged copy: detect at 2x when nothing is found at the working size, and map back.
  // MediaPipe answers with normalized (0-1) points, so multiplying by this canvas's size
  // puts every face in pixels — which maps the 2x pass back to the original for free.
  let faces: Array<Array<{ x: number; y: number }>> = [];
  try {
    let result = landmarker.detect(canvas);
    if (!(result.faceLandmarks ?? []).length) {
      const big = document.createElement("canvas");
      big.width = canvas.width * 2; big.height = canvas.height * 2;
      const ctx = big.getContext("2d");
      if (ctx) { ctx.drawImage(canvas, 0, 0, big.width, big.height); result = landmarker.detect(big); }
    }
    faces = (result.faceLandmarks ?? []).map((pts) => pts.map((p) => ({ x: p.x * canvas.width, y: p.y * canvas.height })));
  } catch {
    // A detect that throws (an image the model chokes on) counts as none found; the
    // centre-region fallback below still gives the visitor a result instead of a dead end.
  }
  if (faces.length) return { canvas, width: canvas.width, height: canvas.height, faces, fallback: false };
  return {
    canvas, width: canvas.width, height: canvas.height, fallback: true,
    // No face the model recognises: the promised fallback swaps through one oval mesh
    // laid over the photo's centre region, where a portrait's face usually sits.
    faces: [ovalMesh(canvas.width * 0.5, canvas.height * 0.45, canvas.width * 0.21, canvas.height * 0.27)],
  };
}

/** The fallback mesh: one centre point and three rings, the same layout on every photo. */
function ovalMesh(cx: number, cy: number, rx: number, ry: number): Array<{ x: number; y: number }> {
  const pts = [{ x: cx, y: cy }];
  const rings: Array<[number, number]> = [[0.4, 8], [0.72, 14], [1, 20]];
  let a0 = 0;
  for (const [r, n] of rings) {
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * r * rx, y: cy + Math.sin(a) * r * ry });
    }
    a0 += Math.PI / n;
  }
  return pts;
}

export function faceBoxes(img: LandmarkedImage): DetectedFace[] {
  return img.faces.map((pts, index) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) {
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    // findFaces already scaled every point to pixels, so the box is used as it is.
    const w = x1 - x0, h = y1 - y0;
    return { index, box: { x: x0, y: y0, w, h }, area: w * h };
  });
}

/** Every face, largest first. */
export function facesBySize(img: LandmarkedImage): DetectedFace[] {
  return faceBoxes(img).sort((a, b) => b.area - a.area);
}

export function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("read"))), "image/png"));
}

// ── pixels ───────────────────────────────────────────────────────────────────

export type SwapItem = { source: LandmarkedImage; sourceFace: number; targetFace: number };

/** Returns the target photo with each listed face replaced, on a new canvas. */
export function swapFaces(target: LandmarkedImage, items: SwapItem[], onStep?: (done: number, total: number) => void): HTMLCanvasElement {
  const { width: W, height: H } = target;
  const ctx = target.canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("read");
  const out = ctx.getImageData(0, 0, W, H);
  const T = out.data;

  for (let k = 0; k < items.length; k++) {
    const { source, sourceFace, targetFace } = items[k];
    const tp = target.faces[targetFace], sp = source.faces[sourceFace];
    if (!tp || !sp) throw new Error("noface");
    const n = Math.min(tp.length, sp.length);
    const tri = triangulate(tp, n, W, H);
    // 1. warp: the source face drawn over the target face's triangles
    const warp = new Float32Array(W * H * 4);
    const mask = new Float32Array(W * H);
    paintTriangles(warp, mask, source, sp, tp, tri, W, H);
    // 2. the pasted face takes the target's shading: the slow difference between the photo and the paste
    const shade = lowFrequency(target.canvas, warp, mask, W, H);
    // 3. feather the edge and composite
    const alpha = feather(mask, W, H);
    for (let p = 0; p < W * H; p++) {
      const a = alpha[p];
      if (a <= 0) continue;
      const q = p * 4;
      for (let c = 0; c < 3; c++) {
        const v = warp[q + c] + shade[p * 3 + c];
        T[q + c] = Math.round(T[q + c] * (1 - a) + Math.min(255, Math.max(0, v)) * a);
      }
      T[q + 3] = 255;
    }
    onStep?.(k + 1, items.length);
  }
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const octx = canvas.getContext("2d");
  if (!octx) throw new Error("read");
  octx.putImageData(out, 0, 0);
  return canvas;
}

const MESH_END = 468; // 468-477 are the irises: they sit inside the eye lids and break the mesh

/** One Delaunay triangulation of the target face's own points (pixels), so neighbouring landmarks stay neighbours. */
function triangulate(tp: Array<{ x: number; y: number }>, n: number, W: number, H: number): { tris: Int32Array; pts: Float32Array } {
  const count = Math.min(n, MESH_END);
  const pts = new Float32Array(count * 2);
  // landmarks are already in pixels (findFaces scales them), so they are used as they are
  for (let i = 0; i < count; i++) { pts[i * 2] = tp[i].x; pts[i * 2 + 1] = tp[i].y; }
  if (count < 3) throw new Error("noface");
  const d = new Delaunay(pts);
  const hull = d.hull.length;
  return { tris: Int32Array.from(d.triangles.subarray(0, (2 * count - 2 - hull) * 3)), pts };
}

/** Sample the source image (bilinear) at (x, y), writing rgb into warp. */
function paintTriangles(warp: Float32Array, mask: Float32Array, source: LandmarkedImage, sp: Array<{ x: number; y: number }>, tp: Array<{ x: number; y: number }>, { tris, pts }: { tris: Int32Array; pts: Float32Array }, W: number, H: number) {
  const sctx = source.canvas.getContext("2d", { willReadFrequently: true });
  if (!sctx) throw new Error("read");
  const S = sctx.getImageData(0, 0, source.width, source.height).data;
  const sx = (i: number) => sp[i].x, sy = (i: number) => sp[i].y;
  const SW = source.width, SH = source.height;

  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const ax = pts[a * 2], ay = pts[a * 2 + 1], bx = pts[b * 2], by = pts[b * 2 + 1], cx = pts[c * 2], cy = pts[c * 2 + 1];
    const minx = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxx = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const miny = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxy = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(det) < 1e-6) continue;
    const sax = sx(a), say = sy(a), sbx = sx(b), sby = sy(b), scx = sx(c), scy = sy(c);
    for (let y = miny; y <= maxy; y++) {
      const py = y + 0.5;
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5;
        const l1 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / det;
        const l2 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-4 || l2 < -1e-4 || l89check(l3)) continue;
        const u = l1 * sax + l2 * sbx + l3 * scx;
        const v = l1 * say + l2 * sby + l3 * scy;
        const p = y * W + x;
        mask[p] = 1;
        sampleBilinear(S, SW, SH, u, v, warp, p * 4);
      }
    }
  }
}
function l89check(v: number) { return v < -1e-4; }

function sampleBilinear(S: Uint8ClampedArray, SW: number, SH: number, u: number, v: number, out: Float32Array, q: number) {
  const x = Math.min(SW - 1.001, Math.max(0, u - 0.5)), y = Math.min(SH - 1.001, Math.max(0, v - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const i00 = (y0 * SW + x0) * 4, i10 = i00 + 4, i01 = (y0 + 1) * SW * 4 + x0 * 4, i11 = i01 + 4;
  for (let c = 0; c < 3; c++) {
    out[q + c] =
      S[i00 + c] * (1 - fx) * (1 - fy) + S[i10 + c] * fx * (1 - fy) + S[i01 + c] * (1 - fx) * fy + S[i11 + c] * fx * fy;
  }
}

/** Slow shading of the photo minus the paste, at a sixth of the resolution. */
function lowFrequency(target: HTMLCanvasElement, warp: Float32Array, mask: Float32Array, W: number, H: number): Float32Array {
  const f = 6;
  const w = Math.ceil(W / f), h = Math.ceil(H / f);
    const small = document.createElement("canvas");
  small.width = w; small.height = h;
  const sctx = small.getContext("2d", { willReadFrequently: true });
  if (!sctx) throw new Error("read");
  sctx.drawImage(target, 0, 0, w, h);
  const td = sctx.getImageData(0, 0, w, h).data;
  // average the paste into the small grid
  const wd = new Float32Array(w * h * 3), m = new Float32Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (!mask[p]) continue;
    const q = ((y / f) | 0) * w + ((x / f) | 0);
    m[q] += 1;
    wd[q * 3] += warp[p * 4]; wd[q * 3 + 1] += warp[p * 4 + 1]; wd[q * 3 + 2] += warp[p * 4 + 2];
  }
  for (let q = 0; q < w * h; q++) if (m[q]) { wd[q * 3] /= m[q]; wd[q * 3 + 1] /= m[q]; wd[q * 3 + 2] /= m[q]; }
  // where the paste is, target minus paste, then smoothed heavily and extended past the mask
  const diff = new Float32Array(w * h * 3), have = new Float32Array(w * h);
  for (let q = 0; q < w * h; q++) if (m[q]) { have[q] = 1; diff[q * 3] = td[q * 4] - wd[q * 3]; diff[q * 3 + 1] = td[q * 4 + 1] - wd[q * 3 + 1]; diff[q * 3 + 2] = td[q * 4 + 2] - wd[q * 3 + 2]; }
  const sm = normalizeBlur(diff, have, w, h, 3, 6);
  // upsample to full resolution
  const out = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, q = ((y / f) | 0) * w + ((x / f) | 0);
    out[p * 3] = sm[q * 3]; out[p * 3 + 1] = sm[q * 3 + 1]; out[p * 3 + 2] = sm[q * 3 + 2];
  }
  return out;
}

/** Box-blur a weighted field `passes` times with radius r; values spread from where `have` is set. */
function normalizeBlur(v: Float32Array, have: Float32Array, w: number, h: number, passes: number, r: number): Float32Array {
  let a = Float32Array.from(v), ha = Float32Array.from(have);
  for (let p = 0; p < passes; p++) {
    const b = new Float32Array(a.length), hb = new Float32Array(ha.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s0 = 0, s1 = 0, s2 = 0, sw = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        const q = yy * w + x, hw = ha[q];
        s0 += a[q * 3] * hw; s1 += a[q * 3 + 1] * hw; s2 += a[q * 3 + 2] * hw; sw += hw;
      }
      const q = y * w + x;
      if (sw > 0) { b[q * 3] = s0 / sw; b[q * 3 + 1] = s1 / sw; b[q * 3 + 2] = s2 / sw; }
      hb[q] = Math.min(1, sw / (2 * r + 1));
    }
    const c = new Float32Array(a.length), hc = new Float32Array(ha.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s0 = 0, s1 = 0, s2 = 0, sw = 0;
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx; if (xx < 0 || xx >= w) continue;
        const q = y * w + xx, hw = hb[q];
        s0 += b[q * 3] * hw; s1 += b[q * 3 + 1] * hw; s2 += b[q * 3 + 2] * hw; sw += hw;
      }
      const q = y * w + x;
      if (sw > 0) { c[q * 3] = s0 / sw; c[q * 3 + 1] = s1 / sw; c[q * 3 + 2] = s2 / sw; }
      hc[q] = Math.min(1, sw / (2 * r + 1));
    }
    a = c; ha = hc;
  }
  return a;
}

/** 1 inside the face, fading to 0 over the last few pixels before its outline. */
function feather(mask: Float32Array, W: number, H: number): Float32Array {
  // distance (in pixels) to the nearest non-face pixel, approximated by two passes
  const INF = 1e6;
  const d = new Float32Array(W * H);
  for (let p = 0; p < W * H; p++) d[p] = mask[p] ? INF : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x; if (!d[p]) continue;
    let v = d[p];
    if (x > 0) v = Math.min(v, d[p - 1] + 1);
    if (y > 0) { v = Math.min(v, d[p - W] + 1); if (x > 0) v = Math.min(v, d[p - W - 1] + 1.4); if (x < W - 1) v = Math.min(v, d[p - W + 1] + 1.4); }
    d[p] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const p = y * W + x; if (!d[p]) continue;
    let v = d[p];
    if (x < W - 1) v = Math.min(v, d[p + 1] + 1);
    if (y < H - 1) { v = Math.min(v, d[p + W] + 1); if (x < W - 1) v = Math.min(v, d[p + W + 1] + 1.4); if (x > 0) v = Math.min(v, d[p + W - 1] + 1.4); }
    d[p] = v;
  }
  const ramp = Math.max(4, Math.round(W / 160));
  const out = new Float32Array(W * H);
  for (let p = 0; p < W * H; p++) out[p] = Math.max(0, Math.min(1, (d[p] - 1) / ramp));
  return out;
}

/** The export copy: at most `maxSide` long, with the site's light mark in a corner. */
export function exportCanvas(result: HTMLCanvasElement, maxSide: number, mark: string, withMark: boolean): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(result.width, result.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(result.width * scale); canvas.height = Math.round(result.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("read");
  ctx.drawImage(result, 0, 0, canvas.width, canvas.height);
  if (withMark) {
    const size = Math.max(12, Math.round(canvas.width / 70));
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    ctx.textAlign = "right"; ctx.textBaseline = "bottom";
    const x = canvas.width - size * 0.8, y = canvas.height - size * 0.6;
    ctx.fillStyle = "rgba(27,16,20,0.35)";
    ctx.fillText(mark, x + 1, y + 1);
    ctx.fillStyle = "rgba(255,248,243,0.9)";
    ctx.fillText(mark, x, y);
  }
  return canvas;
}

