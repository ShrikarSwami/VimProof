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

/** What the camera actually delivered on each try. Shown on the recorder with ?camdebug=1. */
export type CameraTry = { ask: string; reported: string; drawn: string; kept: boolean };
export const cameraLog: { tries: CameraTry[] } = { tries: [] };

const is43 = (w: number, h: number) => w > 0 && h > 0 && Math.abs(Math.max(w, h) / Math.min(w, h) - 4 / 3) < 0.05;

/**
 * The picture's real size, read from a hidden video element. iOS reports the sensor preset in
 * getSettings() (often landscape and sometimes a 16:9 crop) while it draws something else, so
 * the drawn frame is the only number to trust. Falls back to getSettings() if no frame arrives.
 */
async function drawnSize(stream: MediaStream): Promise<{ w: number; h: number }> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  await Promise.race([
    new Promise<void>((r) => {
      if (v.readyState >= 1) r();
      v.onloadedmetadata = () => r();
    }),
    new Promise<void>((r) => setTimeout(r, 1500)),
  ]);
  const size = { w: v.videoWidth, h: v.videoHeight };
  v.srcObject = null;
  if (size.w && size.h) return size;
  const { width = 0, height = 0 } = stream.getVideoTracks()[0]?.getSettings() ?? {};
  return { w: width, h: height };
}

/**
 * Widest view the camera has. Phones: the 4:3 sensor mode. A 16:9 mode is a crop of the sensor,
 * which looks zoomed in. iPhones (Safari and Chrome alike, both WebKit) pick the right preset when
 * asked for landscape sizes, so those go first, then portrait. Laptops: the webcam's native landscape.
 */
export async function openCamera(kind: DeviceType = "phone", facing: Facing = "user", deviceId?: string): Promise<MediaStream> {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  // The back camera is asked for exactly: an "ideal" ask quietly hands back the front camera on a phone or a
  // laptop that has no back one, and the picture just looks un-mirrored. A laptop picks its webcam by id.
  const which: MediaTrackConstraints = deviceId ? { deviceId: { exact: deviceId } } : facing === "environment" ? { facingMode: { exact: "environment" } } : { facingMode: "user" };
  const video = (w: number, h: number) => ({ ...which, width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } });
  const sized: [number, number][] = kind === "laptop" ? [[1920, 1080]] : [[1920, 1440], [1440, 1920], [1280, 960], [960, 1280]];
  const strict = facing === "environment" || !!deviceId; // never fall back to some other camera
  const tries: { ask: string; c: MediaStreamConstraints; check: boolean }[] = [
    ...sized.map(([w, h]) => ({ ask: `${w}x${h}`, c: { audio, video: video(w, h) }, check: kind === "phone" })),
    { ask: "any", c: { audio, video: which }, check: false },
    ...(strict ? [] : [{ ask: "default", c: { audio: true, video: true }, check: false }]),
  ];
  cameraLog.tries = [];

  let lastErr: unknown;
  // First size that worked but wasn't 4:3. Closed right away (iOS runs one capture at a time, so a
  // second open can blank it) and reopened only if no 4:3 size turns up.
  let fallback: (typeof tries)[number] | null = null;
  for (const t of tries) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(t.c);
      const { width = 0, height = 0 } = stream.getVideoTracks()[0]?.getSettings() ?? {};
      const drawn = t.check ? await drawnSize(stream) : { w: 0, h: 0 };
      const entry: CameraTry = { ask: t.ask, reported: `${width}x${height}`, drawn: t.check ? `${drawn.w}x${drawn.h}` : "-", kept: false };
      cameraLog.tries.push(entry);
      if (t.check && !is43(drawn.w, drawn.h)) {
        stopStream(stream);
        fallback ??= t;
        continue;
      }
      if (fallback && !t.check) {
        // Nothing came back 4:3: use the first size that worked rather than whatever the browser defaults to.
        stopStream(stream);
        break;
      }
      entry.kept = true;
      await zoomTo(stream, "min");
      return stream;
    } catch (e) {
      lastErr = e;
      const name = (e as DOMException)?.name;
      cameraLog.tries.push({ ask: t.ask, reported: "error", drawn: name ?? "error", kept: false });
      if (name === "NotAllowedError" || name === "SecurityError") throw e;
    }
  }
  if (fallback) {
    const stream = await navigator.mediaDevices.getUserMedia(fallback.c);
    cameraLog.tries.push({ ask: `${fallback.ask} again`, reported: "-", drawn: "-", kept: true });
    await zoomTo(stream, "min");
    return stream;
  }
  throw lastErr;
}

/** Which way the open camera really faces. Laptop webcams usually don't say: those count as front (mirrored). */
export function actualFacing(stream: MediaStream | null): Facing {
  const f = stream?.getVideoTracks()[0]?.getSettings().facingMode;
  return f === "environment" ? "environment" : "user";
}

/** Cameras on this device. Labels and ids only fill in once camera permission is granted. */
export async function listCameras(): Promise<MediaDeviceInfo[]> {
  try {
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
  } catch {
    return [];
  }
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
