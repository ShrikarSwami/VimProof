import { describe, expect, it } from "vitest";
import { answerRows, playbookJsonl, toCsv } from "@/lib/exporters";
import type { Submission } from "@/lib/types";

const sub: Submission = {
  id: "sub_1", createdAt: "2026-12-14T00:00:00Z", name: "A B", amountCents: 100, timeframe: "week", statsSource: "typed",
  questionIds: ["almost-died", "no-to-yes"],
  segments: [
    { role: "intro", index: 0, questionId: null, prompt: "Introduce yourself.", durationSec: 6, transcript: "Hey, I'm A.", words: [], source: "manual" },
    { role: "answer", index: 1, questionId: "almost-died", prompt: "x", durationSec: 30, transcript: "words", words: [], source: "manual" },
    { role: "answer", index: 2, questionId: "no-to-yes", prompt: "y", durationSec: 10, transcript: "  ", words: [], source: "manual" },
  ],
  transcript: "words", answerSec: 46, videoSec: 60, transcriptSource: "manual", video: null, deviceType: "laptop", device: "",
};

describe("exports", () => {
  it("escapes CSV and blocks formula injection", () => {
    const csv = toCsv([{ a: 'he said "hi", then left', b: "=HYPERLINK(1)" }]);
    expect(csv).toBe('a,b\n"he said ""hi"", then left",\'=HYPERLINK(1)\n');
  });
  it("playbook = one row per answered question, intro left out", () => {
    const rows = answerRows([sub]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ question_id: "almost-died", question: "Tell me about the last deal that almost died on you.", position: 1, answer: "words", tested_question: true });
    expect(JSON.parse(playbookJsonl([sub]).trim())).toMatchObject({ rep: "A B", question_id: "almost-died" });
  });
});
