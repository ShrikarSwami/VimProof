"use client";
// Pull speech out of a video blob for Whisper: decode -> 16kHz mono -> WAV chunks under Vercel's body cap.
import type { Word } from "../types";

const SAMPLE_RATE = 16_000;
const CHUNK_SEC = 90; // 90s * 16k * 2 bytes = 2.9MB per WAV, under the 4.5MB function limit

let ctx: AudioContext | null = null;
function audioCtx(): AudioContext {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
  }
  return ctx;
}

export async function decodeAudio(blob: Blob): Promise<AudioBuffer> {
  const buf = await blob.arrayBuffer();
  const ac = audioCtx();
  return await new Promise<AudioBuffer>((resolve, reject) => {
    // Callback form: older Safari doesn't return a promise.
    const p = ac.decodeAudioData(buf, resolve, reject);
    if (p && typeof (p as Promise<AudioBuffer>).then === "function") (p as Promise<AudioBuffer>).then(resolve, reject);
  });
}

async function toMono16k(buffer: AudioBuffer): Promise<Float32Array> {
  const frames = Math.ceil(buffer.duration * SAMPLE_RATE);
  const OAC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const off = new OAC(1, Math.max(1, frames), SAMPLE_RATE);
  const src = off.createBufferSource();
  src.buffer = buffer;
  src.connect(off.destination);
  src.start();
  const rendered = await off.startRendering();
  return rendered.getChannelData(0);
}

function encodeWav(samples: Float32Array): Blob {
  const out = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  out.setUint32(4, 36 + samples.length * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, SAMPLE_RATE, true);
  out.setUint32(28, SAMPLE_RATE * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  w(36, "data");
  out.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([out], { type: "audio/wav" });
}

async function postChunk(file: Blob, name: string): Promise<{ text: string; words: Word[] }> {
  const form = new FormData();
  form.append("file", file, name);
  const res = await fetch("/api/transcribe", { method: "POST", body: form });
  if (!res.ok) throw new Error(`transcribe ${res.status}`);
  return res.json();
}

/** Whisper path. Throws if the server can't transcribe, so the caller can fall back. */
export async function transcribeVideo(blob: Blob): Promise<{ text: string; words: Word[] }> {
  let samples: Float32Array | null = null;
  try {
    samples = await toMono16k(await decodeAudio(blob));
  } catch {
    samples = null;
  }
  if (!samples) {
    if (blob.size > 4 * 1024 * 1024) throw new Error("can't decode audio and file is too big to send");
    return postChunk(blob, blob.type.includes("webm") ? "clip.webm" : "clip.mp4");
  }
  const per = CHUNK_SEC * SAMPLE_RATE;
  const texts: string[] = [];
  const words: Word[] = [];
  for (let start = 0, i = 0; start < samples.length; start += per, i++) {
    const part = samples.subarray(start, Math.min(samples.length, start + per));
    if (part.length < SAMPLE_RATE * 0.5) break;
    const out = await postChunk(encodeWav(part), `clip-${i}.wav`);
    const offset = start / SAMPLE_RATE;
    texts.push(out.text);
    words.push(...out.words.map((w) => ({ ...w, s: w.s + offset, e: w.e + offset })));
  }
  return { text: texts.join(" ").trim(), words };
}
