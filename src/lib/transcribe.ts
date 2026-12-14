// Server-only. Whisper with word timestamps when OPENAI_API_KEY is set.
// Without it, the client falls back to browser speech recognition or typed captions.
import type { Word } from "./types";

export function whisperEnabled(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

type WhisperVerbose = {
  text: string;
  duration?: number;
  words?: { word: string; start: number; end: number }[];
};

export async function transcribe(file: Blob, filename: string): Promise<{ text: string; words: Word[] }> {
  const form = new FormData();
  form.append("file", file, filename);
  form.append("model", process.env.OPENAI_TRANSCRIBE_MODEL || "whisper-1");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  form.append("language", "en");

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`whisper ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as WhisperVerbose;
  const words: Word[] = (data.words ?? [])
    .map((w) => ({ w: w.word.trim(), s: Math.max(0, w.start), e: Math.max(w.start, w.end) }))
    .filter((w) => w.w.length > 0);
  return { text: (data.text ?? "").trim(), words };
}
