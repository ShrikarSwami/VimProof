import { describe, expect, it } from "vitest";
import { estimateWords, pageAt, paginate, retime } from "@/lib/captions";

describe("captions", () => {
  it("spreads words across the clip in order", () => {
    const w = estimateWords("he said let me think about it", 6);
    expect(w).toHaveLength(7);
    expect(w[0].s).toBeGreaterThanOrEqual(0);
    expect(w[6].e).toBeLessThanOrEqual(6);
    for (let i = 1; i < w.length; i++) expect(w[i].s).toBeCloseTo(w[i - 1].e, 5);
  });
  it("keeps whisper timings when only spelling changes", () => {
    const orig = [{ w: "hey", s: 0.5, e: 0.8 }, { w: "there", s: 0.9, e: 1.2 }];
    expect(retime(orig, "Hey there.", 3)).toEqual([{ w: "Hey", s: 0.5, e: 0.8 }, { w: "there.", s: 0.9, e: 1.2 }]);
    expect(retime(orig, "hey there buddy", 3)).toHaveLength(3);
  });
  it("pages a few words at a time and breaks on punctuation", () => {
    const pages = paginate(estimateWords("So I called him. He picked up on the first ring and said what", 8));
    expect(pages.every((p) => p.words.length <= 3)).toBe(true);
    expect(pages[0].words.map((w) => w.w).join(" ")).toBe("So I called");
    expect(pages[1].words.map((w) => w.w).join(" ")).toBe("him.");
    expect(pageAt(pages, pages[2].s + 0.01)).toBe(pages[2]);
  });
});
