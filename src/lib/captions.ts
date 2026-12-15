// Caption timing helpers. Shared by the renderer (client) and tests.
import type { Word } from "./types";

/** Only for manually entered words without recognition times. */
export function estimateWords(text: string, durationSec: number): Word[] {
  const tokens = text.split(/\s+/).map((t) => t.trim()).filter(Boolean);
  if (!tokens.length || durationSec <= 0) return [];
  const lead = Math.min(0.3, durationSec * 0.05);
  const usable = durationSec - lead - Math.min(0.2, durationSec * 0.1);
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

/** Keep the original time anchors around an edit. Never retime from an intermediate keystroke. */
export function retime(original: Word[], editedText: string, durationSec: number): Word[] {
  const edited = editedText.split(/\s+/).filter(Boolean);
  if (!original.length) return estimateWords(editedText, durationSec);
  if (edited.length === original.length) {
    return original.map((w, i) => ({ ...w, w: edited[i] }));
  }
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const limit = Math.min(edited.length, original.length);
  let left = 0, right = 0;
  while (left < limit && key(original[left].w) === key(edited[left])) left++;
  while (left + right < limit && key(original.at(-1 - right)!.w) === key(edited.at(-1 - right)!)) right++;
  const before = original.slice(0, left).map((w, i) => ({ ...w, w: edited[i] }));
  const after = original.slice(original.length - right).map((w, i) => ({ ...w, w: edited[edited.length - right + i] }));
  const extra = edited.slice(left, edited.length - right);
  if (!extra.length) return [...before, ...after];
  const prev = before.at(-1);
  const end = after[0]?.s ?? durationSec;
  // If there is no pause, split the adjacent word instead of shifting later ones.
  if (prev && end - prev.e < 0.05) prev.e = (prev.s + end) / 2;
  else if (!prev && after.length && end < 0.05) {
    after[0].s = after[0].e / 2;
  }
  const start = prev?.e ?? 0;
  const added = estimateWords(extra.join(" "), (after[0]?.s ?? durationSec) - start);
  return [...before, ...added.map(({ w, s, e }) => ({ w, s: s + start, e: e + start })), ...after];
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
    if (p.s > t) break;
    hit = p;
  }
  return hit && t <= hit.e + 0.15 ? hit : null;
}

/** Join segment transcripts into one clean answer string. */
export function joinTranscript(parts: string[]): string {
  return parts.map((p) => p.trim()).filter(Boolean).join(" ");
}
