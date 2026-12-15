"use client";
// The recognizer sees the same clip-local clock as the video encoder.
import type { Word } from "../types";

const SAMPLE_RATE = 16_000;
const CHUNK_SEC = 90; // 90s * 16k * 2 bytes = 2.9MB per WAV, under the 4.5MB function limit

async function speechAudio(blob: Blob) {
  const { openClip, clipAudio } = await import("./encode");
  const clip = await openClip(blob);
  try {
    const durationSec = clip.duration;
    if (!clip.audio) return { durationSec, samples: new Float32Array() };
    const length = Math.ceil(durationSec * SAMPLE_RATE);
    if (await clip.audio.canDecode()) {
      const audio = await clipAudio(clip, SAMPLE_RATE, length);
      return { durationSec, samples: audio.getChannelData(0) };
    }
    // Older Safari has Web Audio but no AudioDecoder. Preserve the track lead-in.
    const context = new OfflineAudioContext(1, length, SAMPLE_RATE);
    const source = context.createBufferSource();
    source.buffer = await context.decodeAudioData(await blob.arrayBuffer());
    source.connect(context.destination);
    source.start(Math.max(0, (await clip.audio.getFirstTimestamp()) - clip.start));
    return { durationSec, samples: (await context.startRendering()).getChannelData(0) };
  } finally {
    clip.input.dispose();
  }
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

async function whisper(samples: Float32Array) {
  const per = CHUNK_SEC * SAMPLE_RATE;
  const texts: string[] = [];
  const words: Word[] = [];
  for (let start = 0, i = 0; start < samples.length; start += per, i++) {
    const part = samples.subarray(start, Math.min(samples.length, start + per));
    const out = await postChunk(encodeWav(part), `clip-${i}.wav`);
    const offset = start / SAMPLE_RATE;
    texts.push(out.text);
    words.push(...out.words.map((w) => ({ ...w, s: w.s + offset, e: w.e + offset })));
  }
  return { text: texts.join(" ").trim(), words };
}

export async function transcribeVideo(blob: Blob, useWhisper: boolean) {
  const { samples, durationSec } = await speechAudio(blob);
  if (samples.length && useWhisper) {
    try {
      const result = await whisper(samples);
      if (result.words.length) return { ...result, durationSec, source: "whisper" as const };
    } catch {
      // Recover on-device if the server cannot provide word times.
    }
  }
  const { localWords } = await import("./speech");
  const words = samples.length ? await localWords(samples, SAMPLE_RATE).catch(() => []) : [];
  return {
    durationSec,
    words,
    text: words.map((word) => word.w).join(" "),
    source: words.length ? "browser" as const : "manual" as const,
  };
}
