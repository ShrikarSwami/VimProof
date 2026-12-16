"use client";
// Camera + recorder helpers. Targets Mobile Safari (MP4/H.264) and Chrome (MP4 on 126+, else WebM).

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function firstSupported(types: string[]): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of types) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {
      /* ignore */
    }
  }
  return "";
}

/** MP4 first: Instagram and iOS Photos take it everywhere. WebM only if that's all the browser has. */
export function pickVideoMime(): string {
  return firstSupported([
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ]);
}

export function extFor(mime: string): string {
  return mime.includes("mp4") ? "mp4" : mime.includes("webm") ? "webm" : "mp4";
}

export function canRecord(): boolean {
  return typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
}

export type DeviceType = "phone" | "laptop";

/** Phone/tablet vs laptop/desktop. UA first, then touch + coarse pointer (iPadOS says it's a Mac). */
export function deviceType(): DeviceType {
  if (typeof navigator === "undefined") return "phone";
  const uaMobile = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile;
  if (uaMobile || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || isIOS()) return "phone";
  const coarse = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
  return coarse && navigator.maxTouchPoints > 0 ? "phone" : "laptop";
}

export type Facing = "user" | "environment";

/** The size the picture actually plays at, rotation included (iPhones can report settings in sensor orientation). */
async function measure(stream: MediaStream): Promise<{ w: number; h: number }> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  await new Promise<void>((done) => {
    const t = setTimeout(done, 2500);
    v.onloadedmetadata = () => {
      clearTimeout(t);
      done();
    };
    void v.play().catch(() => undefined);
  });
  let w = v.videoWidth;
  let h = v.videoHeight;
  v.pause();
  v.srcObject = null;
  if (!w || !h) ({ width: w = 0, height: h = 0 } = stream.getVideoTracks()[0]?.getSettings() ?? {});
  return { w, h };
}

/**
 * Phones: a vertical picture from the front camera's full 4:3 sensor, at its widest zoom. Some iPhones hand back a
 * landscape stream for a portrait request, which shows as a sideways box or a hard crop, so each shape is measured
 * and only a vertical one is kept. Laptops: the webcam's native landscape, center-cropped by the frame.
 */
export async function openCamera(kind: DeviceType = "phone"): Promise<MediaStream> {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  const video = (shape: MediaTrackConstraints) => ({ facingMode: "user", ...shape, frameRate: { ideal: 30 } });
  const tries: MediaStreamConstraints[] =
    kind === "laptop"
      ? [{ audio, video: video({ width: { ideal: 1920 }, height: { ideal: 1080 } }) }]
      : [
          { audio, video: video({ width: { ideal: 1440 }, height: { ideal: 1920 } }) },
          { audio, video: video({ aspectRatio: { ideal: 3 / 4 } }) },
          { audio, video: video({ width: { ideal: 1920 }, height: { ideal: 1440 } }) },
          { audio, video: video({ width: { ideal: 1080 }, height: { ideal: 1920 } }) },
        ];
  tries.push({ audio, video: { facingMode: "user" } }, { audio: true, video: true });

  if (kind === "laptop") return open(tries);

  // Score each shape: vertical first, then the widest view (4:3 beats a 9:16 crop). One stream open at a time:
  // iPhones mute an open stream when the same camera is asked for again.
  let best: { c: MediaStreamConstraints; score: number } | null = null;
  let lastErr: unknown;
  for (const c of tries) {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(c);
    } catch (e) {
      lastErr = e;
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") throw e;
      continue;
    }
    const { w, h } = await measure(stream);
    const portrait = h > w;
    const fourThree = Math.abs(Math.max(w, h) / Math.max(1, Math.min(w, h)) - 4 / 3) < 0.05;
    if (portrait && fourThree) {
      await zoomTo(stream, "min");
      return stream;
    }
    const score = (portrait ? 2 : 0) + (fourThree ? 1 : 0);
    if (!best || score > best.score) best = { c, score };
    stopStream(stream);
  }
  if (!best) throw lastErr;
  return open([best.c, ...tries]);
}

async function open(tries: MediaStreamConstraints[]): Promise<MediaStream> {
  let lastErr: unknown;
  for (const c of tries) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(c);
      await zoomTo(stream, "min");
      return stream;
    } catch (e) {
      lastErr = e;
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") throw e;
    }
  }
  throw lastErr;
}

export type ZoomRange = { min: number; max: number; step: number; value: number };

/** The camera's optical/digital zoom, where the browser exposes it (most Android Chrome, newer Safari). */
export function zoomRange(stream: MediaStream | null): ZoomRange | null {
  const track = stream?.getVideoTracks()[0];
  const caps = (track?.getCapabilities?.() ?? {}) as { zoom?: { min: number; max: number; step?: number } };
  if (!track || !caps.zoom || !(caps.zoom.max > caps.zoom.min)) return null;
  const value = (track.getSettings() as { zoom?: number }).zoom ?? caps.zoom.min;
  return { min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step || 0.1, value };
}

export async function zoomTo(stream: MediaStream | null, value: number | "min"): Promise<void> {
  const range = zoomRange(stream);
  if (!range) return;
  const zoom = value === "min" ? range.min : Math.min(range.max, Math.max(range.min, value));
  await stream!.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom } as MediaTrackConstraintSet] }).catch(() => undefined);
}

/** Zoom levels to offer as buttons, like the iPhone's .5 / 1x / 2 / 3 row. [] if zoom isn't supported. */
export function zoomStops(range: ZoomRange | null): number[] {
  if (!range) return [];
  const stops = [range.min, 1, 2, 3, 5].filter((z) => z >= range.min && z <= range.max).map((z) => Math.round(z * 10) / 10);
  return [...new Set(stops)].slice(0, 4);
}

/** "0.5" shows as ".5", and the active stop gets an "x", like the Camera app. */
export function zoomLabel(z: number, active: boolean): string {
  const n = z < 1 ? String(z).replace(/^0/, "") : String(z);
  return active ? `${n}×` : n;
}

/** A real torch: some back cameras expose it (Android Chrome, some newer Safari). */
export function hasTorch(stream: MediaStream | null): boolean {
  const track = stream?.getVideoTracks()[0];
  const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
  return caps.torch === true;
}

export async function setTorch(stream: MediaStream | null, on: boolean): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track) return false;
  try {
    await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
    return true;
  } catch {
    return false;
  }
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

export type Take = { blob: Blob; mime: string; durationSec: number };

/** One recorder per take. Duration is wall-clock: MediaRecorder WebM files often report Infinity. */
export class TakeRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private started = 0;
  readonly mime: string;

  constructor(private stream: MediaStream) {
    this.mime = pickVideoMime();
  }

  start() {
    this.chunks = [];
    const opts: MediaRecorderOptions = { videoBitsPerSecond: 3_000_000, audioBitsPerSecond: 128_000 };
    if (this.mime) opts.mimeType = this.mime;
    this.rec = new MediaRecorder(this.stream, opts);
    this.rec.ondataavailable = (e) => {
      if (e.data && e.data.size) this.chunks.push(e.data);
    };
    this.rec.start(1000);
    this.started = performance.now();
  }

  stop(): Promise<Take> {
    const rec = this.rec;
    if (!rec) return Promise.reject(new Error("not recording"));
    return new Promise((resolve) => {
      rec.onstop = () => {
        const mime = rec.mimeType || this.mime || "video/mp4";
        resolve({ blob: new Blob(this.chunks, { type: mime.split(";")[0] }), mime, durationSec: (performance.now() - this.started) / 1000 });
      };
      rec.stop();
      this.rec = null;
    });
  }

  get recording() {
    return this.rec?.state === "recording";
  }
}

/** Duration of an uploaded file. */
export function probeDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const url = URL.createObjectURL(blob);
    const done = (d: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(d) && d > 0 ? d : 0);
    };
    v.onloadedmetadata = () => {
      if (Number.isFinite(v.duration)) return done(v.duration);
      // WebM without duration: seek far to force it.
      v.currentTime = 1e7;
      v.ontimeupdate = () => done(v.duration);
    };
    v.onerror = () => done(0);
    v.src = url;
  });
}

export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if ((e as DOMException)?.name === "AbortError") return "cancelled";
    }
  }
  download(blob, filename);
  return "downloaded";
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
