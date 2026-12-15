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

/** Phones ask for portrait. Laptops ask for the webcam's native landscape, so the 9:16 center crop is predictable. */
export async function openCamera(kind: DeviceType = "phone"): Promise<MediaStream> {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  const size = kind === "laptop" ? { width: { ideal: 1920 }, height: { ideal: 1080 } } : { width: { ideal: 1080 }, height: { ideal: 1920 } };
  const tries: MediaStreamConstraints[] = [
    { audio, video: { facingMode: "user", ...size, frameRate: { ideal: 30 } } },
    { audio, video: { facingMode: "user" } },
    { audio: true, video: true },
  ];
  let lastErr: unknown;
  for (const c of tries) {
    try {
      return await navigator.mediaDevices.getUserMedia(c);
    } catch (e) {
      lastErr = e;
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") throw e;
    }
  }
  throw lastErr;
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
