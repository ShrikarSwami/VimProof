import { describe, expect, it } from "vitest";
import { playbookJsonl, toCsv } from "@/lib/exporters";
import type { Submission } from "@/lib/types";

describe("exports", () => {
  it("escapes CSV and blocks formula injection", () => {
    const csv = toCsv([{ a: 'he said "hi", then left', b: "=HYPERLINK(1)" }]);
    expect(csv).toBe('a,b\n"he said ""hi"", then left",\'=HYPERLINK(1)\n');
  });
  it("writes one playbook line per answered segment", () => {
    const sub = {
      id: "sub_1", createdAt: "2026-12-14T00:00:00Z", name: "A B", amountCents: 100, timeframe: "week", questionId: "almost-died", question: "Q",
      segments: [
        { role: "clip", index: 1, prompt: "cue", durationSec: 30, transcript: "words", words: [], source: "manual", inStory: true },
        { role: "clip", index: 2, prompt: "cue2", durationSec: 10, transcript: "  ", words: [], source: "manual", inStory: false },
      ],
      transcript: "words", answerSec: 40, storySec: 30, transcriptSource: "manual", ref: null, video: null, device: "",
    } as Submission;
    const lines = playbookJsonl([sub]).trim().split("\n");
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ question_id: "almost-died", segment: "clip 1", answer: "words" });
  });
});
