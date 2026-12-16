"use client";
// Shared drawing for the full cut and one-answer shorts.
import { pageAt, paginate, type CaptionPage } from "../captions";
import type { Word } from "../types";
import { videoBitrate } from "./bitrate";
import { pickVideoMime } from "./media";
import {
  ACCENT_TEXT,
  CARD_BLACK,
  CREAM,
  drawOpener,
  drawProofCard,
  drawTitleCard,
  loadCardAssets,
  loadFonts,
  OPENER_SEC,
  readFonts,
  spaced,
  TITLE_SEC,
  type Accent,
  type CardAssets,
  type CardData,
  type Fonts,
} from "./proofcard";

export const OUT_W = 720;
export const OUT_H = 1280;
const S = OUT_W / 1080; // everything is drawn in 1080x1920 units
const END_CARD_SEC = 2.8;
const FADE_SEC = 0.3;

export type RenderTake = {
  blob: Blob;
  words: Word[];
  durationSec: number;
  fit?: boolean; // Full frame
  aspect?: number;
  zoom?: number; // digital zoom
  /** Captions still being written: resolves with the words. The encoder waits for it only when it reaches this clip. */
  ready?: () => Promise<Word[]>;
};

async function settle(scene: Scene) {
  if (scene.kind !== "clip" || !scene.take.ready) return;
  scene.take.words = await scene.take.ready();
  scene.take.ready = undefined;
}

type Ctx = CanvasRenderingContext2D;
type Kit = { card: CardData; accent: Accent; fonts: Fonts; assets: CardAssets };

export type Scene =
  | { kind: "card"; dur: number; draw: (ctx: Ctx, t: number, kit: Kit) => void }
  | { kind: "clip"; take: RenderTake };

export type RenderResult = { blob: Blob; mime: string; width: number; height: number; durationSec: number };

// ---- timelines ----

export type CutAnswer = { takes: RenderTake[]; question: string; n: number }; // "Add to it" can give one answer 2 takes

/** Full cut: PROOF OF WORK + CONGRATS -> intro -> (title card -> answer) x5 -> proof card. */
export function fullCut(intro: RenderTake[], answers: CutAnswer[], total = 5): Scene[] {
  const scenes: Scene[] = [{ kind: "card", dur: OPENER_SEC, draw: (c, t, k) => drawOpener(c, k.card, k.accent, k.fonts, k.assets, t) }];
  intro.forEach((take) => scenes.push({ kind: "clip", take }));
  for (const a of answers) {
    scenes.push({ kind: "card", dur: TITLE_SEC, draw: (c, t, k) => drawTitleCard(c, a.n, total, a.question, k.accent, k.fonts, k.assets, t) });
    a.takes.forEach((take) => scenes.push({ kind: "clip", take }));
  }
  scenes.push(endCard());
  return scenes;
}

/** One-answer short for a story: title card -> answer -> proof card. Under 60s when the answer is under 45s. */
export function shortCut(a: CutAnswer, total = 5): Scene[] {
  return [
    { kind: "card", dur: TITLE_SEC, draw: (c, t, k) => drawTitleCard(c, a.n, total, a.question, k.accent, k.fonts, k.assets, t) },
    ...a.takes.map((take): Scene => ({ kind: "clip", take })),
    endCard(),
  ];
}

function endCard(): Scene {
  return { kind: "card", dur: END_CARD_SEC, draw: (c, _t, k) => drawProofCard(c, k.card, k.accent, k.fonts, k.assets) };
}

export function timelineSec(scenes: Scene[]): number {
  return scenes.reduce((a, s) => a + (s.kind === "card" ? s.dur : s.take.durationSec), 0);
}

// ---- drawing ----

/** Must be called inside the tap handler so iOS lets audio start. */
export function primeAudio(): AudioContext {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ac = new AC();
  void ac.resume();
  return ac;
}

/** Push-in times: caption pages with a number or money in them get a small punch, at most one per 4s. */
export function punchTimes(pages: CaptionPage[]): number[] {
  const out: number[] = [];
  for (const p of pages) {
    if (p.words.some((w) => /[\d$]/.test(w.w)) && (!out.length || p.s - out[out.length - 1] > 4)) out.push(p.s);
  }
  return out;
}

/** Slow 5% push-in across the clip, plus a 3% punch that eases out over 0.5s. */
export function zoomAt(t: number, dur: number, punches: number[]): number {
  let z = 1 + 0.05 * Math.min(1, t / Math.max(1, dur));
  for (const p of punches) {
    const d = t - p;
    if (d >= 0 && d < 0.5) z += 0.03 * (1 - d / 0.5) * Math.min(1, d / 0.08);
  }
  return z;
}

type Picture = HTMLVideoElement | HTMLCanvasElement | OffscreenCanvas;

/** `zoom` = the edit's punch-ins (biased toward the face); `dz` = the rep's own digital zoom, centered like the preview. */
function coverDraw(ctx: Ctx, v: Picture, zoom: number, dz = 1) {
  const vw = "videoWidth" in v ? v.videoWidth : v.width;
  const vh = "videoHeight" in v ? v.videoHeight : v.height;
  const scale = Math.max(1080 / vw, 1920 / vh) * zoom * dz;
  const dw = vw * scale;
  const dh = vh * scale;
  ctx.drawImage(v, (1080 - dw) / 2, (1920 - dh) / 2 - (zoom - 1) * 300, dw, dh); // bias toward the face
}

/**
 * Full frame: the whole camera picture, contained, over a blurred, darkened fill of itself.
 * `picture` is either the source (native aspect) or a frame already contained into the output size.
 */
function fitDraw(ctx: Ctx, v: Picture, zoom: number, aspect?: number, dz = 1) {
  const pw = "videoWidth" in v ? v.videoWidth : v.width;
  const ph = "videoHeight" in v ? v.videoHeight : v.height;
  const a = aspect && aspect > 0 ? aspect : pw / ph;
  const sw = pw / ph > a ? ph * a : pw;
  const sh = pw / ph > a ? ph : pw / a;
  const sx = (pw - sw) / 2;
  const sy = (ph - sh) / 2;
  const bg = Math.max(1080 / sw, 1920 / sh) * 1.08;
  ctx.fillStyle = CARD_BLACK;
  ctx.fillRect(0, 0, 1080, 1920);
  if (typeof (ctx as { filter?: unknown }).filter === "string") {
    ctx.filter = "blur(36px) brightness(0.55)";
    ctx.drawImage(v, sx, sy, sw, sh, (1080 - sw * bg) / 2, (1920 - sh * bg) / 2, sw * bg, sh * bg);
    ctx.filter = "none";
  } else {
    ctx.globalAlpha = 0.35;
    ctx.drawImage(v, sx, sy, sw, sh, (1080 - sw * bg) / 2, (1920 - sh * bg) / 2, sw * bg, sh * bg);
    ctx.globalAlpha = 1;
  }
  const fg = Math.min(1080 / sw, 1920 / sh) * zoom * dz;
  ctx.drawImage(v, sx, sy, sw, sh, (1080 - sw * fg) / 2, (1920 - sh * fg) / 2, sw * fg, sh * fg);
}

function band(ctx: Ctx, k: Kit) {
  const g = ctx.createLinearGradient(0, 0, 0, 470);
  g.addColorStop(0, "rgba(1,28,58,0.88)");
  g.addColorStop(0.6, "rgba(1,28,58,0.45)");
  g.addColorStop(1, "rgba(1,28,58,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1080, 470);
  const wm = k.assets.wordmark;
  const w = 380;
  ctx.drawImage(wm, 540 - w / 2, 64, w, (wm.height / wm.width) * w);
  ctx.textAlign = "center";
  ctx.fillStyle = ACCENT_TEXT[k.accent];
  ctx.font = `176px ${k.fonts.anton}`;
  ctx.save();
  ctx.shadowColor = "rgba(1,28,58,0.55)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.fillText(k.card.amount, 540, 345);
  ctx.restore();
  ctx.fillStyle = CREAM;
  ctx.font = `italic 700 44px ${k.fonts.garamond}`;
  ctx.fillText(k.card.name, 540, 410);
}

function footer(ctx: Ctx, k: Kit) {
  const g = ctx.createLinearGradient(0, 1660, 0, 1920);
  g.addColorStop(0, "rgba(1,28,58,0)");
  g.addColorStop(1, "rgba(1,28,58,0.8)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 1660, 1080, 260);
  ctx.fillStyle = ACCENT_TEXT[k.accent];
  ctx.font = `600 38px ${k.fonts.garamond}`;
  spaced(ctx, "EARN YOUR SEAT.", 540, 1850, 11);
}

/** Few words at a time, bold white condensed caps, live word in the accent. */
function captions(ctx: Ctx, page: CaptionPage | null, t: number, k: Kit) {
  if (!page) return;
  const size = 104;
  ctx.font = `${size}px ${k.fonts.anton}`;
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  const space = ctx.measureText(" ").width;
  const words = page.words.map((w) => ({ ...w, text: w.w.toUpperCase().replace(/[.,;:]+$/, "") }));
  const lines: (typeof words)[] = [[]];
  let lineW = 0;
  for (const w of words) {
    const ww = ctx.measureText(w.text).width;
    if (lines[lines.length - 1].length && lineW + space + ww > 940) {
      lines.push([]);
      lineW = 0;
    }
    lines[lines.length - 1].push(w);
    lineW += (lineW ? space : 0) + ww;
  }
  const lineH = size * 1.08;
  const baseY = 1440 - (lines.length - 1) * lineH;
  lines.forEach((line, li) => {
    const widths = line.map((w) => ctx.measureText(w.text).width);
    const total = widths.reduce((a, b) => a + b, 0) + space * (line.length - 1);
    let x = 540 - total / 2;
    const y = baseY + li * lineH;
    line.forEach((w, i) => {
      const live = t >= w.s && t < w.e;
      ctx.lineWidth = 16;
      ctx.strokeStyle = "rgba(1,28,58,0.85)";
      ctx.strokeText(w.text, x, y);
      if (live && k.accent === "white") {
        ctx.fillStyle = CREAM;
        ctx.fillRect(x - 10, y - size * 0.86, widths[i] + 20, size * 0.98);
        ctx.fillStyle = CARD_BLACK;
      } else {
        ctx.fillStyle = live ? ACCENT_TEXT[k.accent] : "#FFFFFF";
      }
      ctx.fillText(w.text, x, y);
      x += widths[i] + space;
    });
  });
}

export type BeginScene = (scene: Scene) => Promise<(t: number, picture?: Picture) => void>;

// ---- render ----

export async function renderTimeline(opts: {
  scenes: Scene[];
  card: CardData;
  accent: Accent;
  audio: AudioContext; // from primeAudio() in the tap handler
  onProgress?: (p: number) => void;
}): Promise<RenderResult> {
  const { scenes, onProgress } = opts;
  const fonts = readFonts();
  await loadFonts(fonts);
  const kit: Kit = { card: opts.card, accent: opts.accent, fonts, assets: await loadCardAssets() };
  const total = timelineSec(scenes);

  const canvas = document.createElement("canvas");
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const unit = () => ctx.setTransform(S, 0, 0, S, 0, 0);
  unit();
  ctx.fillStyle = CARD_BLACK;
  ctx.fillRect(0, 0, 1080, 1920);

  // Snapshot of the last frame, so every card fades in over whatever came before.
  const last = document.createElement("canvas");
  last.width = OUT_W;
  last.height = OUT_H;
  const snap = () => last.getContext("2d")!.drawImage(canvas, 0, 0);

  let done = 0;
  let percent = -1;
  const begin: BeginScene = async (scene) => {
    await settle(scene); // the clip's captions, if they're still being written
    const offset = done;
    const dur = scene.kind === "card" ? scene.dur : scene.take.durationSec;
    done += dur;
    const pages = scene.kind === "clip" ? paginate(scene.take.words) : [];
    const punches = punchTimes(pages);
    if (scene.kind === "card") snap();
    return (t, picture) => {
      if (scene.kind === "card") {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(last, 0, 0);
        unit();
        ctx.globalAlpha = Math.min(1, t / FADE_SEC);
        scene.draw(ctx, t, kit);
        ctx.globalAlpha = 1;
      } else if (picture) {
        if (scene.take.fit) fitDraw(ctx, picture, zoomAt(t, dur, punches), scene.take.aspect, scene.take.zoom);
        else coverDraw(ctx, picture, zoomAt(t, dur, punches), scene.take.zoom);
        band(ctx, kit);
        captions(ctx, pageAt(pages, t), t, kit);
        footer(ctx, kit);
      }
      const next = Math.min(99, Math.floor(100 * (offset + t) / total));
      if (percent !== next) {
        percent = next;
        onProgress?.(percent / 100);
      }
    };
  };

  let result: RenderResult;
  try {
    const { encode } = await import("./encode");
    result = await encode(canvas, scenes, begin);
  } catch (error) {
    // Legacy Safari and devices with playback-only codecs can still export.
    console.warn("Using real-time video export", error);
    done = 0;
    // Real-time recording can't pause between scenes, so every caption has to be in first.
    for (const scene of scenes) await settle(scene);
    ctx.fillStyle = CARD_BLACK;
    ctx.fillRect(0, 0, 1080, 1920);
    result = await recordPlayback(canvas, scenes, begin, opts.audio);
  }
  onProgress?.(1);
  return result;
}

// Compatibility path: the same media element feeds sound and picture.
// Never start an independent AudioBuffer or retry with the sound muted.
async function recordPlayback(canvas: HTMLCanvasElement, scenes: Scene[], begin: BeginScene, ac: AudioContext): Promise<RenderResult> {
  await ac.resume();
  const dest = ac.createMediaStreamDestination();
  const video = document.createElement("video");
  video.playsInline = true;
  const source = ac.createMediaElementSource(video);
  source.connect(dest);
  // Keep audio packets flowing through the silent cards.
  const silence = ac.createConstantSource();
  silence.offset.value = 0;
  silence.connect(dest);
  silence.start();
  const stream = canvas.captureStream(30);
  stream.addTrack(dest.stream.getAudioTracks()[0]);
  const mime = pickVideoMime();
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: videoBitrate(timelineSec(scenes)), audioBitsPerSecond: 128_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve) => { rec.onstop = () => resolve(); });
  const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
  const start = ac.currentTime;
  try {
    rec.start();
    for (const scene of scenes) {
      const draw = await begin(scene);
      if (scene.kind === "card") {
        const from = ac.currentTime;
        while (ac.currentTime - from < scene.dur) {
          draw(ac.currentTime - from);
          await nextFrame();
        }
        continue;
      }
      const url = URL.createObjectURL(scene.take.blob);
      try {
        video.src = url;
        await video.play();
        let lastTime = -1, lastChange = performance.now();
        // A wrapped MP4 last-frame duration can prevent ended from firing.
        while (!video.ended && video.currentTime < scene.take.durationSec + 0.05) {
          if (video.currentTime !== lastTime) {
            lastTime = video.currentTime;
            lastChange = performance.now();
            draw(lastTime, video);
          } else if (video.error || performance.now() - lastChange > 8000) {
            throw new Error("Clip playback stalled");
          }
          await nextFrame();
        }
      } finally {
        video.pause();
        video.removeAttribute("src");
        video.load();
        URL.revokeObjectURL(url);
      }
    }
  } finally {
    if (rec.state !== "inactive") rec.stop();
    silence.stop();
    source.disconnect();
    stream.getTracks().forEach((track) => track.stop());
  }
  await stopped;
  const type = (rec.mimeType || mime || "video/mp4").split(";")[0];
  return { blob: new Blob(chunks, { type }), mime: type, width: OUT_W, height: OUT_H, durationSec: ac.currentTime - start };
}
