// Caption timing helpers. Shared by the renderer (client) and tests.
import type { Word } from "./types";

/** No real timestamps (browser speech / typed captions): spread words across the clip by length. */
export function estimateWords(text: string, durationSec: number): Word[] {
  const tokens = text.split(/\s+/).map((t) => t.trim()).filter(Boolean);
  if (!tokens.length || durationSec <= 0) return [];
  const lead = Math.min(0.3, durationSec * 0.05);
  const usable = Math.max(0.1, durationSec - lead - 0.2);
  const weights = tokens.map((t) => Math.max(2, t.replace(/[^\w]/g, "").length) + 1.5);
  const total = weights.reduce((a, b) => a + b, 0);
  let t = lead;
  return tokens.map((w, i) => {
    const d = (weights[i] / total) * usable;
    const word = { w, s: t, e: t + d };
    t += d;
    return word;
  });
}

/** Keep Whisper timings when the edited text has the same words; otherwise re-estimate. */
export function retime(original: Word[], editedText: string, durationSec: number): Word[] {
  const edited = editedText.split(/\s+/).filter(Boolean);
  if (edited.length === original.length && original.length > 0) {
    return original.map((w, i) => ({ ...w, w: edited[i] }));
  }
  return estimateWords(editedText, durationSec);
}

export type CaptionPage = { words: Word[]; s: number; e: number };

/**
 * Group words into on-screen pages of a few words each (DESIGN_LANGUAGE: few-word chunks, no caption spam).
 * Break on punctuation, a pause > 0.6s, or maxWords.
 */
export function paginate(words: Word[], maxWords = 3, maxChars = 18): CaptionPage[] {
  const pages: CaptionPage[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) pages.push({ words: cur, s: cur[0].s, e: cur[cur.length - 1].e });
    cur = [];
  };
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    if (cur.length && (cur.length >= maxWords || chars > maxChars || (prev && w.s - prev.e > 0.6))) flush();
    cur.push(w);
    if (/[.!?,;:]$/.test(w.w)) flush();
  });
  flush();
  // Hold each page until the next one starts so captions don't blink off mid-sentence.
  for (let i = 0; i < pages.length - 1; i++) {
    const gap = pages[i + 1].s - pages[i].e;
    if (gap > 0 && gap < 0.8) pages[i].e = pages[i + 1].s;
  }
  return pages;
}

export function pageAt(pages: CaptionPage[], t: number): CaptionPage | null {
  // Latest page that has started wins, so a held page never covers the next one.
  let hit: CaptionPage | null = null;
  for (const p of pages) {
    if (p.s - 0.05 > t) break;
    hit = p;
  }
  return hit && t <= hit.e + 0.15 ? hit : null;
}

/** Join segment transcripts into one clean answer string. */
export function joinTranscript(parts: string[]): string {
  return parts.map((p) => p.trim()).filter(Boolean).join(" ");
}
