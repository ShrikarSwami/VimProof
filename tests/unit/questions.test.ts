import { describe, expect, it } from "vitest";
import { pickSet, QUESTIONS, swapQuestion } from "@/lib/questions";

describe("question bank", () => {
  it("has 24 unique questions, 8 tested, none asking for dollars", () => {
    expect(QUESTIONS).toHaveLength(24);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(24);
    expect(QUESTIONS.filter((q) => q.tested)).toHaveLength(8);
    for (const q of QUESTIONS) expect(`${q.text} ${q.cue} ${q.nudge}`).not.toMatch(/\$|how much|make this/i);
  });

  it("gives each rep 5: tested first, 2 tested + 3 new, no repeats, stable per name", () => {
    const s = pickSet("Shrikar Swami");
    expect(s).toHaveLength(5);
    expect(s[0].tested).toBe(true);
    expect(s.filter((q) => q.tested)).toHaveLength(2);
    expect(new Set(s.map((q) => q.id)).size).toBe(5);
    expect(pickSet("shrikar swami ").map((q) => q.id)).toEqual(s.map((q) => q.id));
  });

  it("different reps mostly get different sets", () => {
    const names = Array.from({ length: 40 }, (_, i) => `Rep Number ${i}`);
    const sets = new Set(names.map((n) => pickSet(n).map((q) => q.id).sort().join()));
    expect(sets.size).toBeGreaterThanOrEqual(38);
  });

  it("puts questions a rep already answered at the back", () => {
    const first = pickSet("Collin West");
    const again = pickSet("Collin West", first.map((q) => q.id));
    expect(again.filter((q) => first.some((f) => f.id === q.id))).toHaveLength(0);
  });

  it("swaps within the same pool and never duplicates", () => {
    const s = pickSet("Riker Pratt");
    const out = swapQuestion(s, 2);
    expect(out[2].id).not.toBe(s[2].id);
    expect(out[2].tested).toBe(s[2].tested);
    expect(new Set(out.map((q) => q.id)).size).toBe(5);
  });
});
