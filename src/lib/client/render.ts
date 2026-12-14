"use client";
// Timeline renderer. Plays scenes (brand cards and recorded clips) through a 9:16 canvas,
// burns in captions, adds subtle push-ins, and records canvas + audio with MediaRecorder.
// Runs in real time on the phone: a 2-minute cut takes about 2 minutes.
import { pageAt, paginate, type CaptionPage } from "../captions";
import type { Word } from "../types";
import { decodeAudio } from "./audio";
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

export type RenderTake = { blob: Blob; words: Word[]; durationSec: number };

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

function coverDraw(ctx: Ctx, v: HTMLVideoElement, zoom: number) {
  const vw = v.videoWidth || 720;
  const vh = v.videoHeight || 1280;
  const scale = Math.max(1080 / vw, 1920 / vh) * zoom;
  const dw = vw * scale;
  const dh = vh * scale;
  ctx.drawImage(v, (1080 - dw) / 2, (1920 - dh) / 2 - (zoom - 1) * 300, dw, dh); // bias toward the face
}

function band(ctx: Ctx, k: Kit) {
  const g = ctx.createLinearGradient(0, 0, 0, 470);
  g.addColorStop(0, "rgba(23,20,17,0.88)");
  g.addColorStop(0.6, "rgba(23,20,17,0.45)");
  g.addColorStop(1, "rgba(23,20,17,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1080, 470);
  const wm = k.assets.wordmark;
  const w = 380;
  ctx.drawImage(wm, 540 - w / 2, 64, w, (wm.height / wm.width) * w);
  ctx.textAlign = "center";
  ctx.fillStyle = ACCENT_TEXT[k.accent];
  ctx.font = `176px ${k.fonts.anton}`;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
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
  g.addColorStop(0, "rgba(23,20,17,0)");
  g.addColorStop(1, "rgba(23,20,17,0.8)");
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
      const live = t >= w.s && t <= w.e + 0.05;
      ctx.lineWidth = 16;
      ctx.strokeStyle = "rgba(0,0,0,0.85)";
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

function waitFor(el: HTMLVideoElement, ev: string, ms = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error(`${ev} timeout`)), ms);
    el.addEventListener(
      ev,
      () => {
        clearTimeout(to);
        resolve();
      },
      { once: true },
    );
  });
}

function frames(step: (elapsedSec: number) => boolean): Promise<void> {
  const start = performance.now();
  return new Promise((resolve) => {
    const tick = () => {
      if (step((performance.now() - start) / 1000)) return resolve();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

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

  const ac = opts.audio;
  await ac.resume().catch(() => undefined);
  const dest = ac.createMediaStreamDestination();
  // Keep audio flowing through the silent cards. Without it Chrome's MP4 muxer drops the
  // video frames before the first sound (the opener vanished) and the audio drifts.
  const hum = ac.createOscillator();
  const hush = ac.createGain();
  hush.gain.value = 0.00001;
  hum.connect(hush).connect(dest);
  hum.start();
  const clips = scenes.filter((s): s is Extract<Scene, { kind: "clip" }> => s.kind === "clip");
  const buffers = new Map<RenderTake, AudioBuffer | null>();
  await Promise.all(clips.map(async (c) => buffers.set(c.take, await decodeAudio(c.take.blob).catch(() => null))));

  // Muted video element; sound comes from decoded buffers. If one failed to decode,
  // that clip's own audio is routed through WebAudio instead.
  const video = document.createElement("video");
  video.playsInline = true;
  video.muted = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("muted", "");
  let elementSource: MediaElementAudioSourceNode | null = null;

  const stream = canvas.captureStream(30);
  dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const mime = pickVideoMime();
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 128_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((r) => (rec.onstop = () => r()));

  let done = 0;
  const progress = (local: number) => onProgress?.(Math.min(0.99, (done + local) / total));
  rec.start(500);

  try {
    for (const scene of scenes) {
      if (scene.kind === "card") {
        snap();
        await frames((el) => {
          const t = Math.min(el, scene.dur);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(last, 0, 0);
          unit();
          ctx.globalAlpha = Math.min(1, t / FADE_SEC);
          scene.draw(ctx, t, kit);
          ctx.globalAlpha = 1;
          progress(t);
          return el >= scene.dur;
        });
        done += scene.dur;
        continue;
      }

      const take = scene.take;
      const url = URL.createObjectURL(take.blob);
      const pages = paginate(take.words);
      const punches = punchTimes(pages);
      video.src = url;
      video.load();
      await waitFor(video, "loadeddata").catch(() => undefined);

      const buf = buffers.get(take) ?? null;
      let src: AudioBufferSourceNode | null = null;
      if (buf) {
        video.muted = true;
        src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(dest);
      } else {
        video.muted = false;
        if (!elementSource) {
          elementSource = ac.createMediaElementSource(video);
          elementSource.connect(dest);
        }
      }
      const playing = waitFor(video, "playing").catch(() => undefined);
      await video.play().catch(() => {
        video.muted = true; // autoplay with sound blocked: keep going silent rather than stall
        return video.play();
      });
      await playing;
      src?.start(0, Math.max(0, video.currentTime));

      await new Promise<void>((resolve) => {
        let finished = false;
        const end = () => {
          if (!finished) {
            finished = true;
            resolve();
          }
        };
        video.onended = end;
        const hardStop = setTimeout(end, (take.durationSec + 2) * 1000); // WebM sometimes never fires ended
        void frames(() => {
          if (finished) {
            clearTimeout(hardStop);
            return true;
          }
          const t = video.currentTime;
          ctx.fillStyle = CARD_BLACK;
          ctx.fillRect(0, 0, 1080, 1920);
          coverDraw(ctx, video, zoomAt(t, take.durationSec, punches));
          band(ctx, kit);
          captions(ctx, pageAt(pages, t), t, kit);
          footer(ctx, kit);
          progress(Math.min(t, take.durationSec));
          if (t >= take.durationSec + 0.25) end();
          return false;
        });
      });
      try {
        src?.stop();
      } catch {
        /* already stopped */
      }
      video.pause();
      URL.revokeObjectURL(url);
      done += take.durationSec;
    }
  } finally {
    rec.stop();
    await stopped;
    hum.stop();
    stream.getTracks().forEach((t) => t.stop());
  }
  onProgress?.(1);
  const outMime = (rec.mimeType || mime || "video/mp4").split(";")[0];
  return { blob: new Blob(chunks, { type: outMime }), mime: outMime, width: OUT_W, height: OUT_H, durationSec: total };
}
