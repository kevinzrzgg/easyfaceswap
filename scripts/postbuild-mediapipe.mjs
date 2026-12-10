// Puts the MediaPipe FaceLandmarker runtime into dist/mediapipe/: the wasm files from
// @mediapipe/tasks-vision and the face_landmarker model, pinned by sha256.
// public/ is source and the model is a large runtime file, so it is fetched here, not stored.
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";

const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const MODEL_SHA256 = "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff";
const out = path.join("dist", "mediapipe");
const wasmOut = path.join(out, "wasm");
const cache = path.join(".cache", "mediapipe", "face_landmarker.task");

const sha = (buf) => createHash("sha256").update(buf).digest("hex");

await mkdir(wasmOut, { recursive: true });
await mkdir(path.dirname(cache), { recursive: true });
await cp(path.join("node_modules", "@mediapipe", "tasks-vision", "wasm"), wasmOut, { recursive: true });

let model = null;
try { model = await readFile(cache); } catch { model = null; }
if (!model || sha(model) !== MODEL_SHA256) {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`face_landmarker download failed: ${res.status}`);
  model = Buffer.from(await res.arrayBuffer());
  if (sha(model) !== MODEL_SHA256) throw new Error(`face_landmarker sha256 mismatch: ${sha(model)}`);
  await writeFile(cache, model);
}
await writeFile(path.join(out, "face_landmarker.task"), model);
console.log(`mediapipe: wasm copied, face_landmarker.task ${(model.length / 1048576).toFixed(2)} MB, sha256 ok`);
