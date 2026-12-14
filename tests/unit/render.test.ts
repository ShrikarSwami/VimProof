import { describe, expect, it } from "vitest";
import { fullCut, punchTimes, shortCut, timelineSec, zoomAt } from "@/lib/client/render";
import { paginate, estimateWords } from "@/lib/captions";

const take = (d: number) => ({ blob: new Blob(), words: [], durationSec: d });

describe("edit timeline", () => {
  it("full cut = opener, intro, (title, answer) x5, proof card", () => {
    const answers = [1, 2, 3, 4, 5].map((n) => ({ takes: [take(20)], question: `Q${n}`, n }));
    const s = fullCut([take(8)], answers);
    expect(s.map((x) => x.kind)).toEqual(["card", "clip", ...Array(5).fill(["card", "clip"]).flat(), "card"]);
    expect(timelineSec(s)).toBeCloseTo(3.6 + 8 + 5 * (1.8 + 20) + 2.8, 5);
  });
  it("a short stays under 60s with a capped 45s answer", () => {
    expect(timelineSec(shortCut({ takes: [take(45)], question: "Q", n: 1 }))).toBeLessThan(60);
  });
  it("push-in stays subtle and punches on numbers", () => {
    const pages = paginate(estimateWords("we closed 3 jobs that week and then 12 more after", 8));
    const p = punchTimes(pages);
    expect(p.length).toBeGreaterThanOrEqual(1);
    expect(zoomAt(0, 10, [])).toBe(1);
    expect(zoomAt(10, 10, [])).toBeCloseTo(1.05);
    expect(zoomAt(p[0] + 0.1, 8, p)).toBeLessThan(1.09);
  });
});
