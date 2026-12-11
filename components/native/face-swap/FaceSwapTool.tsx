"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import Link from "next/link";
import { Dropzone, PrimaryAction, ToolFrame } from "@/components/Layout";
import {
  EXPORT_SIDE, FREE_LIMIT, WORK_SIDE,
  exportCanvas, facesBySize, findFaces, getLandmarker, readAsImageSource, swapFaces, toBlob, toCanvas,
  type DetectedFace, type LandmarkedImage, type SwapItem,
} from "@/lib/face-swap/engine";
import { fill, type UiStrings } from "@/lib/ui-strings";
import { noteToolUsed } from "@/lib/tool-used";
import OfferProof from "@/components/OfferProof";

const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const STORE = "easyfaceswap.free";
const MARK = "easyfaceswap.com";
const ACCEPT = "image/jpeg,image/png,image/webp";
const SAMPLES = ["/images/sample-people.jpg", "/images/well-lit-portrait.jpg"];

export type FaceSwapMode = "single" | "multiple";
export type FaceSwapToolProps = { ui: Record<string, string>; mode?: FaceSwapMode; id?: string };

type Photo = { id: string; name: string; bytes: number; thumb: string; lm: LandmarkedImage; faces: DetectedFace[]; face: number };
type SlotStatus = "empty" | "model" | "reading" | "ok" | "noface" | "bad";
type Slot = { status: SlotStatus; photo?: Photo; note?: string };
type Phase = "idle" | "working" | "done" | "error";
type Result = { before: string; after: string; width: number; height: number };
type Key = "original" | "face" | "group";

const empty = (): Slot => ({ status: "empty" });
const mb = (n: number) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;
const month = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth()}`; };
const readCount = () => { try { const d = JSON.parse(localStorage.getItem(STORE) || "null") as { month?: string; n?: number } | null; return d && d.month === month() ? Number(d.n) || 0 : 0; } catch { return 0; } };

/** Reads one file, finds its faces and returns it with a small thumbnail. Throws Error("type" | "large" | "read" | "model" | "noface"). */
async function loadPhoto(file: File, onModel: (text: string) => void, ui: Record<string, string>): Promise<Photo> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("type");
  if (file.size > MAX_INPUT_BYTES) throw new Error("large");
  let src: ImageBitmap | HTMLImageElement;
  try { src = await readAsImageSource(file); } catch { throw new Error("read"); }
  const canvas = toCanvas(src, WORK_SIDE);
  onModel(fill(ui.stageModel, { mb: "…" }));
  let landmarker;
  try { landmarker = await getLandmarker((loaded) => onModel(fill(ui.stageModel, { mb: mb(loaded) }))); }
  catch { throw new Error("model"); }
  const lm = await findFaces(landmarker, canvas);
  const faces = facesBySize(lm);
  if (!faces.length) throw new Error("noface");
  const thumb = document.createElement("canvas");
  thumb.width = 320; thumb.height = Math.max(1, Math.round(320 * lm.height / lm.width));
  thumb.getContext("2d")?.drawImage(canvas, 0, 0, thumb.width, thumb.height);
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: file.name, bytes: file.size, thumb: thumb.toDataURL("image/jpeg", 0.82), lm, faces, face: faces[0].index };
}

const sampleFile = async (url: string): Promise<File> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error("read");
  return new File([await response.blob()], url.split("/").pop() ?? "sample.jpg", { type: response.headers.get("content-type")?.split(";")[0] || "image/jpeg" });
};

export default function FaceSwapTool({ ui, mode = "single", id = "face-swap" }: FaceSwapToolProps) {
  const single = mode === "single";
  const [original, setOriginal] = useState<Slot>(empty);
  const [facePhoto, setFacePhoto] = useState<Slot>(empty);
  const [group, setGroup] = useState<Slot>(empty);
  const [portraits, setPortraits] = useState<Photo[]>([]);
  const [portraitNote, setPortraitNote] = useState<string | null>(null);
  const [portraitBusy, setPortraitBusy] = useState(false);
  const [replace, setReplace] = useState(0);
  const [use, setUse] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const [many, setMany] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState(0);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<{ where: string; code: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pos, setPos] = useState(50);
  const [used, setUsed] = useState(0);
  const [over, setOver] = useState<Key | "portraits" | null>(null);
  const [nudge, setNudge] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cancelled = useRef(false);
  const chooseButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const resultRef = useRef<HTMLElement | null>(null);

  useEffect(() => { setUsed(readCount()); }, []);
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase !== "done" || !resultRef.current) return;
    const box = resultRef.current.getBoundingClientRect();
    if (box.bottom > window.innerHeight || box.top < 80) resultRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [phase]);

  const busy = phase === "working";
  const limit = used >= FREE_LIMIT;
  const slots: Record<Key, Slot> = { original, face: facePhoto, group };
  const paired = picks.length > 0 && picks.length <= portraits.length;
  const ready = single ? original.status === "ok" && facePhoto.status === "ok" : group.status === "ok" && paired;
  const blocked = many;
  // A no-face photo is a real input the tool can read. The primary stays pressable so the visitor sees the error beside the slot.
  const noFaceLoaded = [original, facePhoto, group].some((slot) => slot.status === "noface");
  const primaryDisabled = busy ? false : noFaceLoaded ? false : !ready || limit || blocked;
  const mainPhoto = (single ? original : group).photo ?? null;

  const failure = (e: unknown): Slot => {
    const code = e instanceof Error ? e.message : "";
    if (code === "type") return { status: "bad", note: ui.errType };
    if (code === "large") return { status: "bad", note: fill(ui.errTooLarge, { limit: "25 MB" }) };
    if (code === "model") return { status: "bad", note: ui.errModel };
    if (code === "noface") return { status: "noface" };
    return { status: "bad", note: ui.errRead };
  };
  const noFaceText = (key: Key) => (key === "face" ? ui.errNoFaceFace : key === "group" ? ui.errNoFaceGroup : ui.errNoFaceOriginal);

  const take = async (key: Key, file: File) => {
    const set = key === "original" ? setOriginal : key === "face" ? setFacePhoto : setGroup;
    setPhase("idle"); setError(null); setNudge(null);
    set({ status: "reading" });
    try {
      const photo = await loadPhoto(file, (text) => set((s) => ({ ...s, status: "model", note: text })), ui);
      if (!photo.faces.length) {
        set({ status: "noface", message: noFaceText(key) });
        setPhase("error");
        setError({ code: "no_face", message: noFaceText(key) });
        return;
      }
      set({ status: "ok", photo });
      if (key === "original") setReplace(photo.faces[0].index);
      if (key === "face") setUse(photo.faces[0].index);
      if (key === "group") { setPicks([photo.faces[0].index]); setMany(false); }
    } catch (e) {
      const failed = failure(e);
      set(failed);
      // A photo the tool cannot use is an error state, shown where the visitor is looking.
      setPhase("error"); setError({ where: key, code: failed.status === "noface" ? "noface" : "bad" });
    }
  };

  const addPortraits = async (files: File[]) => {
    setPhase("idle"); setError(null); setNudge(null); setPortraitBusy(true);
    const next: Photo[] = [];
    const notes: string[] = [];
    for (const file of files) {
      setPortraitNote(fill(ui.slotReadingName, { name: file.name }));
      try { next.push(await loadPhoto(file, (text) => setPortraitNote(text), ui)); }
      catch (e) { const s = failure(e); notes.push(`${file.name}: ${s.status === "noface" ? ui.slotNoFace : s.note}`); }
    }
    setPortraitBusy(false);
    setPortraitNote(notes.length ? notes.join(" ") : null);
    if (next.length) setPortraits((list) => [...list, ...next].slice(0, 5));
  };

  const onInput = (key: Key | "portraits") => (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (!files.length) return;
    if (key === "portraits") void addPortraits(files); else void take(key, files[0]);
  };

  const dragProps = (key: Key | "portraits") => ({
    onDragOver: (event: DragEvent) => { if (Array.from(event.dataTransfer.types).includes("Files")) { event.preventDefault(); setOver(key); } },
    onDragLeave: () => setOver((k) => (k === key ? null : k)),
    onDrop: (event: DragEvent) => {
      event.preventDefault(); setOver(null);
      const files = [...event.dataTransfer.files];
      if (!files.length) return;
      if (key === "portraits") void addPortraits(files); else void take(key, files[0]);
    },
  });

  const togglePick = (index: number) => {
    setError(null); if (phase === "error") setPhase("idle");
    const next = picks.includes(index)
      ? (picks.length === 1 ? picks : picks.filter((i) => i !== index))
      : [...picks, index].sort((a, b) => a - b);
    setPicks(next); setMany(next.length > 1);
  };

  const loadSample = async () => {
    setError(null); if (phase === "error") setPhase("idle");
    try {
      const [groupFile, portraitFile] = await Promise.all(SAMPLES.map(sampleFile));
      if (single) {
        const [target, source] = await Promise.all([loadPhoto(groupFile, (text) => setOriginal({ status: "model", note: text }), ui), loadPhoto(portraitFile, (text) => setFacePhoto({ status: "model", note: text }), ui)]);
        setOriginal({ status: "ok", photo: target });
        setFacePhoto({ status: "ok", photo: source });
        await runPair(target, source);
      } else {
        const [target, source] = await Promise.all([loadPhoto(groupFile, (text) => setGroup({ status: "model", note: text }), ui), loadPhoto(portraitFile, () => undefined, ui)]);
        setGroup({ status: "ok", photo: target });
        setPortraits([source]);
        setReplace(target.faces[0].index);
        await runPair(target, source);
      }
    } catch (reason) {
      const code = reason instanceof Error ? reason.message : "read";
      setError({ where: "run", code: code === "noface" || code === "model" ? code : "generic" });
    }
  };

  const label = busy ? ui.btnCancel
    : !ready ? (single
      ? original.status !== "ok" ? ui.btnAddOriginal : ui.btnAddFace
      : group.status !== "ok" ? ui.btnAddGroup : picks.length === 0 ? ui.btnPickFace : ui.btnAddPortrait)
    : limit ? ui.btnLimit
    : blocked ? ui.btnOneAtATime
    : ui.btnSwap;

  const press = () => {
    if (busy) { cancelled.current = true; return; }
    if (ready && !limit && !blocked) { void run(); return; }
    if (limit || blocked) return;
    const noFace = (Object.keys(slots) as Key[]).find((key) => slots[key].status === "noface");
    if (noFace) { setPhase("error"); setError({ where: noFace, code: "noface" }); return; }
    const first = !single
      ? group.status !== "ok" ? "group" : picks.length === 0 ? "group-pick" : "portraits"
      : original.status !== "ok" ? "original" : "face";
    const el = chooseButtons.current[first];
    el?.focus(); el?.scrollIntoView({ block: "center", behavior: "smooth" });
    setNudge(first);
    window.setTimeout(() => setNudge(null), 1200);
  };

  const runPair = async (target: Photo, source: Photo) => {
    cancelled.current = false;
    noteToolUsed(single ? "face-swap-single" : "face-swap-multiple");
    setPhase("working"); setError(null); setProgress(8); setStage(1);
    try {
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (cancelled.current) { setPhase("idle"); return; }
      setProgress(35); setStage(2);
      const canvas = swapFaces(target.lm, [{ source: source.lm, sourceFace: source.face, targetFace: target.face }], (done, total) => setProgress(35 + Math.round(55 * done / total)));
      if (cancelled.current) { setPhase("idle"); setProgress(0); return; }
      canvasRef.current = canvas;
      const [before, after] = await Promise.all([toBlob(target.lm.canvas), toBlob(canvas)]);
      if (cancelled.current) { setPhase("idle"); setProgress(0); return; }
      setResult({ before: URL.createObjectURL(before), after: URL.createObjectURL(after), width: canvas.width, height: canvas.height });
      setProgress(100); setStage(3); setPhase("done");
      const n = readCount() + 1; setUsed(n);
      try { localStorage.setItem(STORE, JSON.stringify({ month: month(), n })); } catch { /* storage off: the counter is not kept */ }
    } catch (e) {
      setPhase("error");
      setError({ where: "run", code: e instanceof Error && e.message === "noface" ? "noface" : "generic" });
    }
  };

  const run = async () => {
    const target = mainPhoto?.lm;
    const items: SwapItem[] = single
      ? original.photo && facePhoto.photo ? [{ source: facePhoto.photo.lm, sourceFace: use, targetFace: replace }] : []
      : picks.map((targetFace, i) => portraits[i] ? { source: portraits[i].lm, sourceFace: portraits[i].face, targetFace } : null).filter((item): item is SwapItem => item !== null);
    if (!target || !items.length) return;
    cancelled.current = false;
    noteToolUsed(single ? "face-swap-single" : "face-swap-multiple");
    setPhase("working"); setError(null); setProgress(8); setStage(1);
    try {
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (cancelled.current) { setPhase("idle"); return; }
      setProgress(35); setStage(2);
      await new Promise((resolve) => setTimeout(resolve, 60));
      const canvas = swapFaces(target, items, (done, total) => setProgress(35 + Math.round(55 * done / total)));
      if (cancelled.current) { setPhase("idle"); setProgress(0); return; }
      canvasRef.current = canvas;
      const [before, after] = await Promise.all([toBlob(target.canvas), toBlob(canvas)]);
      if (cancelled.current) { setPhase("idle"); setProgress(0); return; }
      setResult({ before: URL.createObjectURL(before), after: URL.createObjectURL(after), width: canvas.width, height: canvas.height });
      setProgress(100); setStage(3); setPhase("done");
      const n = used + 1; setUsed(n);
      try { localStorage.setItem(STORE, JSON.stringify({ month: month(), n })); } catch { /* storage off: the counter is not kept */ }
    } catch (e) {
      setPhase("error");
      setError({ where: "run", code: e instanceof Error && e.message === "noface" ? "noface" : "generic" });
    }
  };

  const download = async () => {
    const canvas = canvasRef.current;
    if (!canvas) { setResult(null); setPhase("error"); setError({ where: "result", code: "gone" }); return; }
    const blob = await toBlob(exportCanvas(canvas, EXPORT_SIDE, MARK, true));
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "easy-face-swap.png";
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const again = () => {
    setResult(null); canvasRef.current = null; setPhase("idle"); setError(null); setProgress(0); setStage(0); setPos(50);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const stageNames = [ui.stageDetect, ui.stageBlend, ui.stageDone];
  const slotId = { original: "esrc", face: "etgt", group: "egroup" } as const;
  const slotMark = { original: "eSrc", face: "etgt", group: "egroup" } as const;
  const slotTitle = { original: ui.slotOriginalTitle, face: ui.slotFaceTitle, group: ui.slotGroupTitle };
  const slotPick = { original: ui.slotOriginalPick, face: ui.slotFacePick, group: ui.slotGroupPick };
  const pick = (el: HTMLButtonElement | null, name: string) => { chooseButtons.current[name] = el; };
  const pickButton = (name: string) => chooseButtons.current[name];

  const ringLabel = (n: number) => fill(ui.pickedFace, { n });

  const rings = (photo: Photo, chosen: number | number[], onPick: (index: number) => void, name: string) => (
    <div className="fs-faces" data-faces="" data-count={photo.faces.length} role="group" aria-label={name}>
      {photo.faces.map((face, order) => {
        const on = Array.isArray(chosen) ? chosen.includes(face.index) : chosen === face.index;
        const cx = (face.box.x + face.box.w / 2) / photo.lm.width;
        const cy = (face.box.y + face.box.h / 2) / photo.lm.height;
        return (
          <button key={face.index} type="button" className="fs-ring" data-face-pick="" aria-pressed={on} aria-label={ringLabel(order + 1)}
            style={{ left: `${cx * 100}%`, top: `${cy * 100}%` }} onClick={() => onPick(face.index)}>{order + 1}</button>
        );
      })}
    </div>
  );

  const slot = (key: Key) => {
    const s = slots[key];
    const filled = s.photo;
    const showRings = filled && (key !== "face" || single);
    return (
      <div className="fs-slot" data-slot={slotMark[key]} data-status={s.status} data-faces={filled ? filled.faces.length : undefined} {...dragProps(key)}>
        <input id={slotId[key]} name={slotId[key]} data-tool-input={key === "group" ? "egroup" : key === "original" ? "esrc" : "etgt"} data-input={slotId[key]} className="fs-file" type="file" accept={ACCEPT} aria-label={slotTitle[key]} onChange={onInput(key)} />
        <Dropzone over={over === key}>
          {filled ? (
            <div className="fs-filled">
              <div className="fs-filled-photo">
                <img src={filled.thumb} alt={filled.name} width={320} height={Math.round(320 * filled.lm.height / filled.lm.width)} />
                {showRings ? rings(filled, key === "original" ? replace : key === "face" ? use : picks, key === "original" ? setReplace : key === "face" ? setUse : togglePick, slotPick[key]) : null}
              </div>
              <div className="fs-filled-meta">
                <p className="fs-name">{filled.name}</p>
                <p className="fs-meta">{mb(filled.bytes)} · {fill(ui.slotFaceCount, { n: filled.faces.length })}</p>
                <button type="button" className="fs-btn" ref={(el) => pick(el, key)} onClick={() => document.getElementById(slotId[key])?.click()}>{ui.slotChange}</button>
              </div>
            </div>
          ) : (
            <>
              <p className="fs-slot-title">{slotTitle[key]}</p>
              <p className="fs-slot-note" role="status">{s.status === "model" ? s.note : s.status === "reading" ? ui.slotReading : ui.slotHint}</p>
              <button type="button" className="fs-btn" ref={(el) => pick(el, key)} data-nudge={nudge === key ? "" : undefined} onClick={() => document.getElementById(slotId[key])?.click()}>{ui.slotChoose}</button>
            </>
          )}
        </Dropzone>
        {s.note && s.status === "bad" ? <p className="fs-err">{s.note}</p> : null}
        {s.status === "noface" ? <p className="fs-err"><strong>{ui.slotNoFace}</strong> {noFaceText(key)}</p> : null}
      </div>
    );
  };

  const orderIn = (photo: Photo, index: number) => photo.faces.findIndex((f) => f.index === index) + 1;

  const portraitsSlot = (
    <div className="fs-slot fs-slot-list" data-slot="eportraits" data-status={portraits.length ? "ok" : "empty"} data-faces={portraits.length || undefined} {...dragProps("portraits")}>
      <input id="eportraits" name="eportraits" data-tool-input="eportraits" data-input="eportraits" className="fs-file" type="file" accept={ACCEPT} multiple aria-label={ui.slotPortraitsTitle} onChange={onInput("portraits")} />
      <Dropzone over={over === "portraits"}>
        {portraits.length ? (
          <ul className="fs-portraits">
            {portraits.map((photo, order) => (
              <li key={photo.id} className="fs-portrait">
                <img src={photo.thumb} alt={photo.name} width={72} height={Math.round(72 * photo.lm.height / photo.lm.width)} />
                <div className="fs-portrait-meta">
                  <p className="fs-name">{photo.name}</p>
                  <p className="fs-meta">{fill(ui.slotFaceCount, { n: photo.faces.length })}{order < picks.length ? ` · ${fill(ui.pairLine, { a: ringLabel(order + 1), b: ringLabel(orderIn(mainPhoto as Photo, picks[order])) })}` : ""}</p>
                  {photo.faces.length > 1 ? (
                    <label className="fs-select">
                      <span>{ui.faceInPhoto}</span>
                      <select value={photo.face} onChange={(event) => setPortraits((list) => list.map((p) => p.id === photo.id ? { ...p, face: Number(event.target.value) } : p))}>
                        {photo.faces.map((face, i) => <option key={face.index} value={face.index}>{i + 1}</option>)}
                      </select>
                    </label>
                  ) : null}
                </div>
                <button type="button" className="fs-link" onClick={() => setPortraits((list) => list.filter((p) => p.id !== photo.id))}>{ui.remove}</button>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p className="fs-slot-title">{ui.slotPortraitsTitle}</p>
            <p className="fs-slot-note" role="status">{portraitBusy ? ui.slotReading : ui.slotHint}</p>
          </>
        )}
      </Dropzone>
      <button type="button" className="fs-btn" ref={(el) => pick(el, "portraits")} data-nudge={nudge === "portraits" ? "" : undefined} onClick={() => document.getElementById("eportraits")?.click()}>{ui.slotAddFace}</button>
      {portraitNote ? <p className="fs-err" role="status">{portraitNote}</p> : null}
    </div>
  );

  const input = (
    <div className="fs-input">
      <div className="fs-slots">
        {single ? slot("original") : slot("group")}
        {single ? slot("face") : portraitsSlot}
      </div>
      <div className="fs-run-options">
        {(
          <label className="fs-select">
            <span>{ui.facesPerRun}</span>
            <select id="epaid" name="epaid" data-input="epaid" value={many ? "many" : "one"} onChange={(event) => setMany(event.target.value === "many")}>
              <option value="one">{ui.facesOne}</option>
              <option value="many">{ui.facesMany}</option>
            </select>
          </label>
        )}
        <p className="fs-pairs" data-faces-count={picks.length}>
          {!single ? (paired ? picks.map((p, i) => `${ringLabel(orderIn(mainPhoto as Photo, p))} ← ${portraits[i].name}`).join(" · ") : ui.pickHint)
            : original.photo && original.photo.faces.length > 1 ? fill(ui.manyFaces, { n: original.photo.faces.length }) : ""}
        </p>
      </div>
      {many ? (
        <p className="fs-note fs-pro" data-shipsite-paywall="" data-shipsite-moment="limit" data-shipsite-offer="pro-monthly" data-shipsite-tier="pro">
          <strong>{ui.proManyTitle}</strong> {ui.proMany}{" "}
          <Link href="/pricing/" data-shipsite-cta="" data-shipsite-moment="limit" data-shipsite-offer="pro-monthly" data-shipsite-tier="pro">{ui.proLine}</Link>
          <OfferProof refund={ui.offerRefund} empty={ui.offerProofEmpty} countLabel={ui.offerProofCount} />
        </p>
      ) : null}
      {limit ? (
        <p className="fs-note fs-pro" data-shipsite-paywall="" data-shipsite-moment="limit" data-shipsite-offer="pro-monthly" data-shipsite-tier="pro">
          <strong>{fill(ui.limitTitle, { n: FREE_LIMIT })}</strong> {ui.limitLine}{" "}
          <Link href="/pricing/" data-shipsite-cta="" data-shipsite-moment="limit" data-shipsite-offer="pro-monthly" data-shipsite-tier="pro">{ui.proLine}</Link>
          <OfferProof refund={ui.offerRefund} empty={ui.offerProofEmpty} countLabel={ui.offerProofCount} />
        </p>
      ) : null}
      {busy ? (
        <div className="fs-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-valuetext={stageNames[stage - 1]}>
          <div className="fs-progress-bar"><span style={{ width: `${progress}%` }} /></div>
          <ol className="fs-steps" aria-label={ui.stepsLabel}>
            {stageNames.map((name, i) => <li key={name} data-step={i + 1} aria-current={stage === i + 1 ? "step" : undefined} data-done={stage > i + 1 ? "" : undefined}>{i + 1}. {name}</li>)}
          </ol>
        </div>
      ) : null}
      <PrimaryAction className="fs-primary" data-tool-primary="" data-tool-action="primary" data-jtbd-action="" onClick={press} aria-disabled={primaryDisabled ? "true" : undefined} aria-busy={busy ? "true" : undefined} data-state={phase}>
        {label}
      </PrimaryAction>
      {error && error.code !== "noface" ? (
        <p className="fs-err fs-run-error" role="alert">{error.code === "gone" ? ui.errGone : error.code === "model" ? ui.errModel : ui.errGeneric} <button type="button" className="fs-link" onClick={() => void run()}>{ui.retry}</button></p>
      ) : null}
      <p className="fs-free">{ui.freeLine}</p>
      <a className="fs-link fs-sample load-sample" data-shipsite-example="" href={`#${id}`} onClick={(event) => { event.preventDefault(); void loadSample(); }}>{ui.loadSample}</a>
    </div>
  );

  const output = result ? (
    <figure className="fs-compare" data-tool-output="" ref={resultRef} data-state="done">
      <div className="fs-stage-box">
        <img className="fs-after" src={result.after} alt={ui.after} width={result.width} height={result.height} />
        <img className="fs-before" src={result.before} alt={ui.before} width={result.width} height={result.height} style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
        <span className="fs-handle" style={{ left: `${pos}%` }} aria-hidden="true" />
        <span className="fs-tag" data-side="before">{ui.before}</span>
        <span className="fs-tag" data-side="after">{ui.after}</span>
      </div>
      <figcaption>
        <label className="fs-slider">
          <span>{ui.compare}</span>
          <input id="fs-range" type="range" min={0} max={100} value={pos} onChange={(event) => setPos(Number(event.target.value))} />
          <output htmlFor="fs-range">{pos}% {ui.before.toLowerCase()}</output>
        </label>
        <div className="fs-result-actions">
          <button type="button" className="fs-download" data-download="" data-shipsite-export="" onClick={() => void download()}>{ui.download}</button>
          <button type="button" className="fs-link" onClick={again}>{ui.btnAgain}</button>
        </div>
        <p className="fs-note">{fill(ui.resultLine, { w: Math.round(result.width * EXPORT_SIDE / Math.max(result.width, result.height)), h: Math.round(result.height * EXPORT_SIDE / Math.max(result.width, result.height)) })}</p>
      </figcaption>
    </figure>
  ) : null;

  return (
    // The root carries the capability contract QA's real-use run and the platform's tool events read: data-capability
    // and data-operation sit on one element. ToolFrame cannot take them, so the frame is wrapped by the tool's own root.
    <div ref={frameRef} className="fs-tool-root ss-tool" data-capability={single ? "face-swap-single" : "face-swap-multiple"} data-operation={single ? "swap-face" : "swap-faces"} data-tool-output-state={phase} data-state={phase === "done" ? "done" : phase === "working" ? "working" : phase === "error" ? "error" : "idle"}>
      <ToolFrame id={`${id}-tool`} label={ui.toolLabel} state={phase === "done" ? "success" : phase} error={error?.code} className={`fs-tool fs-${mode}`} input={input} result={output} />
    </div>
  );
}

FaceSwapTool.displayName = "FaceSwapTool";
