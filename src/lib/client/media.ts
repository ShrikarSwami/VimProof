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
 * The picture's real size, read from a hidden video element as it actually plays, rotation
 * included. iOS reports the sensor preset in getSettings() (often landscape, sometimes a 16:9
 * crop) while it draws something else, so the drawn frame is the only number to trust.
 * Falls back to getSettings() if no frame arrives.
 */
async function drawnSize(stream: MediaStream): Promise<{ w: number; h: number }> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  await new Promise<void>((done) => {
    const t = setTimeout(done, 2500);
    const finish = () => {
      clearTimeout(t);
      done();
    };
    if (v.readyState >= 1) finish();
    else v.onloadedmetadata = finish;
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
 * Widest view the camera has, as a vertical picture. Phones: the front (or flipped-to back)
 * camera's full 4:3 sensor at its widest zoom; a 16:9 mode is a crop of the sensor, which
 * looks zoomed in, and some iPhones hand back a landscape stream for a portrait request,
 * which shows as a sideways box or a hard crop. So each shape is measured by the picture it
 * really draws (never the reported size) and scored: vertical first, then 4:3. Portrait
 * shapes are asked first; the landscape asks stay in the list because some iPhones only pick
 * the right preset for those, and the drawn picture decides either way. Laptops: the webcam's
 * native landscape, center-cropped by the frame.
 */
export async function openCamera(kind: DeviceType = "phone", facing: Facing = "user", deviceId?: string): Promise<MediaStream> {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  // The back camera is asked for exactly: an "ideal" ask quietly hands back the front camera on a phone or a
  // laptop that has no back one, and the picture just looks un-mirrored. A laptop picks its webcam by id.
  const which: MediaTrackConstraints = deviceId ? { deviceId: { exact: deviceId } } : facing === "environment" ? { facingMode: { exact: "environment" } } : { facingMode: "user" };
  const video = (shape: MediaTrackConstraints) => ({ ...which, ...shape, frameRate: { ideal: 30 } });
  const sized = (w: number, h: number) => ({ ask: `${w}x${h}`, c: { audio, video: video({ width: { ideal: w }, height: { ideal: h } }) } });
  const strict = facing === "environment" || !!deviceId; // never fall back to some other camera
  const tries: { ask: string; c: MediaStreamConstraints }[] =
    kind === "laptop"
      ? [sized(1920, 1080), { ask: "any", c: { audio, video: which } }, ...(strict ? [] : [{ ask: "default", c: { audio: true, video: true } }])]
      : [
          sized(1440, 1920),
          { ask: "3:4", c: { audio, video: video({ aspectRatio: { ideal: 3 / 4 } }) } },
          sized(1920, 1440),
          sized(1080, 1920),
          sized(1280, 960),
          sized(960, 1280),
          { ask: "any", c: { audio, video: which } },
          ...(strict ? [] : [{ ask: "default", c: { audio: true, video: true } }]),
        ];
  cameraLog.tries = [];

  // One stream open at a time: iPhones mute an open stream when the same camera is asked for
  // again, so a shape that isn't kept is closed right away and only reopened at the end.
  let best: { t: (typeof tries)[number]; score: number } | null = null;
  let lastErr: unknown;
  for (const t of tries) {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(t.c);
    } catch (e) {
      lastErr = e;
      const name = (e as DOMException)?.name;
      cameraLog.tries.push({ ask: t.ask, reported: "error", drawn: name ?? "error", kept: false });
      if (name === "NotAllowedError" || name === "SecurityError") throw e;
      continue;
    }
    const { width = 0, height = 0 } = stream.getVideoTracks()[0]?.getSettings() ?? {};
    if (kind === "laptop") {
      cameraLog.tries.push({ ask: t.ask, reported: `${width}x${height}`, drawn: "-", kept: true });
      await zoomTo(stream, "min");
      return stream;
    }
    const drawn = await drawnSize(stream);
    const entry: CameraTry = { ask: t.ask, reported: `${width}x${height}`, drawn: `${drawn.w}x${drawn.h}`, kept: false };
    cameraLog.tries.push(entry);
    // Vertical first, then the widest view (4:3 beats a 9:16 crop). A vertical 4:3 is the
    // whole sensor standing up: keep it on the spot, fully zoomed out.
    const score = (drawn.h > drawn.w ? 2 : 0) + (is43(drawn.w, drawn.h) ? 1 : 0);
    if (score === 3) {
      entry.kept = true;
      await zoomTo(stream, "min");
      return stream;
    }
    if (!best || score > best.score) best = { t, score };
    stopStream(stream);
  }
  if (!best) throw lastErr;
  // Nothing drew vertical 4:3: reopen the best-scoring shape that worked (earliest ask wins
  // ties), then the rest in order if that reopen fails.
  const fallback = best.t;
  for (const t of [fallback, ...tries.filter((x) => x !== fallback)]) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(t.c);
      cameraLog.tries.push({ ask: `${t.ask} again`, reported: "-", drawn: "-", kept: true });
      await zoomTo(stream, "min");
      return stream;
    } catch (e) {
      lastErr = e;
      const name = (e as DOMException)?.name;
      cameraLog.tries.push({ ask: `${t.ask} again`, reported: "error", drawn: name ?? "error", kept: false });
      if (name === "NotAllowedError" || name === "SecurityError") throw e;
    }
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
