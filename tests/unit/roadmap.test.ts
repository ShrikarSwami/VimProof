import { describe, expect, it } from "vitest";
import { ownerNumbers, rulesRoadmap } from "@/lib/roadmap";
import { QUIZ, sanitizeAnswers } from "@/lib/quiz";
import type { Audience } from "@/lib/types";

const firstAnswers = (a: Audience) =>
  Object.fromEntries(QUIZ[a].map((q) => [q.id, q.kind === "multi" ? [q.options[0]] : q.options[0]]));

describe("roadmap rules", () => {
  it("has 19 questions per branch, unique ids", () => {
    for (const a of ["owner", "seller", "learner"] as Audience[]) {
      expect(QUIZ[a]).toHaveLength(19);
      expect(new Set(QUIZ[a].map((q) => q.id)).size).toBe(19);
    }
  });

  it("builds a complete roadmap for every bottleneck and every branch", () => {
    for (const a of ["owner", "seller", "learner"] as Audience[]) {
      const r = rulesRoadmap(a, firstAnswers(a));
      expect(r.steps).toHaveLength(3);
      expect(r.stat.value).toBeTruthy();
      expect(r.diagnosis.length).toBeGreaterThan(40);
      expect(r.generatedBy).toBe("rules");
    }
    const bottlenecks = QUIZ.owner.find((q) => q.id === "bottleneck")!.options;
    for (const b of bottlenecks) {
      const r = rulesRoadmap("owner", { ...firstAnswers("owner"), bottleneck: b });
      expect(r.steps.map((s) => s.when.slice(0, 2))).toEqual(["01", "02", "03"]);
      expect(r.diagnosis).not.toMatch(/undefined|NaN/);
    }
  });

  it("computes the owner leak from their numbers", () => {
    const n = ownerNumbers({ missed: "6–15", close: "5–6", ticket: "$200–500", leads: "20–50", speed: "Same day", followup: "Nothing" });
    // missed 10*4.3*.55=23.65, slow 35*.2*.55=3.85, quiet 35*.45*.1=1.575 -> 29.075 jobs * $350 = 10,176 -> 10,200
    expect(n.leakMonthly).toBe(10200);
  });

  it("drops answers that aren't real options", () => {
    const clean = sanitizeAnswers("owner", { niche: "Pressure washing", years: "<script>", sources: ["Referrals", "hacked"], nope: "x" });
    expect(clean).toEqual({ niche: "Pressure washing", sources: ["Referrals"] });
  });
});
