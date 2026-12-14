"use client";
// Story renderer: plays the chosen takes through a 9:16 canvas, burns in captions and the proof band,
// ends on the proof card, and records the canvas + audio with MediaRecorder. Runs in real time on the phone.
import { pageAt, paginate, type CaptionPage } from "../captions";
import type { Word } from "../types";
import { decodeAudio } from "./audio";
import { pickVideoMime } from "./media";
import {
  ACCENTS,
  ACCENT_TEXT,
  CARD_BLACK,
  CREAM,
  drawProofCard,
  loadCardAssets,
  loadFonts,
  readFonts,
  spaced,
  type Accent,
  type CardAssets,
  type CardData,
  type Fonts,
} from "./proofcard";

export const OUT_W = 720;
export const OUT_H = 1280;
const S = OUT_W / 1080; // draw in 1080-unit space
const END_CARD_SEC = 2.6;

export type RenderTake = { blob: Blob; words: Word[]; durationSec: number };

export type RenderResult = { blob: Blob; mime: string; width: number; height: number; durationSec: number };

type AudioPlan = { ac: AudioContext; dest: MediaStreamAudioDestinationNode; buffers: (AudioBuffer | null)[] };

/** Must be called inside the tap handler so iOS lets audio start. */
export function primeAudio(): AudioContext {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ac = new AC();
  void ac.resume();
  return ac;
}

function coverDraw(ctx: CanvasRenderingContext2D, v: HTMLVideoElement) {
  const vw = v.videoWidth || 720;
  const vh = v.videoHeight || 1280;
  const scale = Math.max(1080 / vw, 1920 / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  ctx.drawImage(v, (1080 - dw) / 2, (1920 - dh) / 2, dw, dh);
}

function band(ctx: CanvasRenderingContext2D, d: CardData, accent: Accent, fonts: Fonts, assets: CardAssets) {
  const g = ctx.createLinearGradient(0, 0, 0, 470);
  g.addColorStop(0, "rgba(23,20,17,0.88)");
  g.addColorStop(0.6, "rgba(23,20,17,0.45)");
  g.addColorStop(1, "rgba(23,20,17,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1080, 470);

  const wm = assets.wordmark;
  const w = 380;
  ctx.drawImage(wm, 540 - w / 2, 64, w, (wm.height / wm.width) * w);

  ctx.textAlign = "center";
  ctx.fillStyle = ACCENT_TEXT[accent];
  ctx.font = `176px ${fonts.anton}`;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.fillText(d.amount, 540, 345);
  ctx.restore();

  ctx.fillStyle = CREAM;
  ctx.font = `italic 700 44px ${fonts.garamond}`;
  ctx.fillText(d.name, 540, 410);
}

function footer(ctx: CanvasRenderingContext2D, accent: Accent, fonts: Fonts) {
  const g = ctx.createLinearGradient(0, 1660, 0, 1920);
  g.addColorStop(0, "rgba(23,20,17,0)");
  g.addColorStop(1, "rgba(23,20,17,0.8)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 1660, 1080, 260);
  ctx.fillStyle = ACCENT_TEXT[accent];
  ctx.font = `600 38px ${fonts.garamond}`;
  spaced(ctx, "EARN YOUR SEAT.", 540, 1850, 11);
}

/** Few words at a time, bold white condensed caps, live word in the accent. */
function captions(ctx: CanvasRenderingContext2D, page: CaptionPage | null, t: number, accent: Accent, fonts: Fonts) {
  if (!page) return;
  const size = 104;
  ctx.font = `${size}px ${fonts.anton}`;
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  const space = ctx.measureText(" ").width;
  const words = page.words.map((w) => ({ ...w, text: w.w.toUpperCase().replace(/[.,;:]+$/, "") }));
  // Wrap to two lines max at 940 units.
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
      if (live && accent === "white") {
        ctx.fillStyle = CREAM;
        ctx.fillRect(x - 10, y - size * 0.86, widths[i] + 20, size * 0.98);
        ctx.fillStyle = CARD_BLACK;
      } else {
        ctx.fillStyle = live ? ACCENT_TEXT[accent] : "#FFFFFF";
      }
      ctx.fillText(w.text, x, y);
      x += widths[i] + space;
    });
  });
}

async function planAudio(ac: AudioContext, takes: RenderTake[]): Promise<AudioPlan> {
  const dest = ac.createMediaStreamDestination();
  const buffers = await Promise.all(takes.map((t) => decodeAudio(t.blob).catch(() => null)));
  return { ac, dest, buffers };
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

export async function renderStory(opts: {
  takes: RenderTake[];
  card: CardData;
  accent: Accent;
  audio: AudioContext; // from primeAudio() in the tap handler
  onProgress?: (p: number) => void;
}): Promise<RenderResult> {
  const { takes, card, accent, onProgress } = opts;
  const fonts = readFonts();
  await loadFonts(fonts);
  const assets = await loadCardAssets();

  const canvas = document.createElement("canvas");
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.fillStyle = CARD_BLACK;
  ctx.fillRect(0, 0, 1080, 1920);

  const audio = await planAudio(opts.audio, takes);
  await audio.ac.resume().catch(() => undefined);

  // Video element: muted always. Sound comes from decoded buffers; if a buffer failed to decode,
  // route that element's own audio through WebAudio instead.
  const video = document.createElement("video");
  video.playsInline = true;
  video.muted = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("muted", "");
  let elementSource: MediaElementAudioSourceNode | null = null;

  const stream = canvas.captureStream(30);
  audio.dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));

  const mime = pickVideoMime();
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 128_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((r) => (rec.onstop = () => r()));

  const total = takes.reduce((a, t) => a + t.durationSec, 0) + END_CARD_SEC;
  let doneSec = 0;
  rec.start(500);

  for (let i = 0; i < takes.length; i++) {
    const take = takes[i];
    const url = URL.createObjectURL(take.blob);
    const pages = paginate(take.words);
    video.src = url;
    video.load();
    await waitFor(video, "loadeddata").catch(() => undefined);

    const buf = audio.buffers[i];
    let src: AudioBufferSourceNode | null = null;
    if (buf) {
      video.muted = true;
      src = audio.ac.createBufferSource();
      src.buffer = buf;
      src.connect(audio.dest);
    } else {
      video.muted = false;
      if (!elementSource) {
        elementSource = audio.ac.createMediaElementSource(video);
        elementSource.connect(audio.dest);
      }
    }

    const playing = waitFor(video, "playing").catch(() => undefined);
    await video.play().catch(() => {
      // Autoplay with sound blocked: fall back to silent video rather than stalling.
      video.muted = true;
      return video.play();
    });
    await playing;
    src?.start(0, Math.max(0, video.currentTime));

    await new Promise<void>((resolve) => {
      let finished = false;
      const end = () => {
        if (finished) return;
        finished = true;
        resolve();
      };
      video.onended = end;
      // Safety: MediaRecorder WebM sometimes never fires ended.
      const hardStop = setTimeout(end, (take.durationSec + 2) * 1000);
      const frame = () => {
        if (finished) return clearTimeout(hardStop);
        const t = video.currentTime;
        ctx.fillStyle = CARD_BLACK;
        ctx.fillRect(0, 0, 1080, 1920);
        coverDraw(ctx, video);
        band(ctx, card, accent, fonts, assets);
        captions(ctx, pageAt(pages, t), t, accent, fonts);
        footer(ctx, accent, fonts);
        onProgress?.(Math.min(0.99, (doneSec + Math.min(t, take.durationSec)) / total));
        if (t >= take.durationSec + 0.25) return end();
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    try {
      src?.stop();
    } catch {
      /* already stopped */
    }
    video.pause();
    URL.revokeObjectURL(url);
    doneSec += take.durationSec;
  }

  // End card: fade the proof card in over the last frame, hold, done.
  const last = document.createElement("canvas");
  last.width = OUT_W;
  last.height = OUT_H;
  last.getContext("2d")!.drawImage(canvas, 0, 0);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const frame = () => {
      const el = (performance.now() - start) / 1000;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(last, 0, 0);
      ctx.setTransform(S, 0, 0, S, 0, 0);
      ctx.globalAlpha = Math.min(1, el / 0.45);
      drawProofCard(ctx, card, accent, fonts, assets);
      ctx.globalAlpha = 1;
      onProgress?.(Math.min(0.99, (doneSec + el) / total));
      if (el >= END_CARD_SEC) return resolve();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

  rec.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  onProgress?.(1);
  const outMime = (rec.mimeType || mime || "video/mp4").split(";")[0];
  return { blob: new Blob(chunks, { type: outMime }), mime: outMime, width: OUT_W, height: OUT_H, durationSec: total };
}

export { ACCENTS };
