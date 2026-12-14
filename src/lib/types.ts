// Shared record shapes. These are the structured outputs: what lands in the DB and the exports.

export type Word = { w: string; s: number; e: number }; // word, start sec, end sec (segment-relative)

export type SegmentRole = "clip" | "followup" | "hook" | "upload";

export type TranscriptSource = "whisper" | "browser" | "manual" | "none";

export type SegmentRecord = {
  role: SegmentRole;
  index: number; // clip 1-4, followup 1-2, hook 0
  prompt: string; // the cue / follow-up / hook line shown on screen
  durationSec: number;
  transcript: string;
  words: Word[];
  source: TranscriptSource;
  inStory: boolean;
};

export type RefScore = {
  scores: Record<"moment" | "words" | "turn" | "play" | "hook" | "length" | "clean", number>;
  total: number;
  blame: string;
  evidence: string;
  roast: string;
  fix: string;
  best_line: string;
  play: string;
  hedged_quotes: string[];
  trim_before_posting: string[];
};

export type Submission = {
  id: string;
  createdAt: string;
  name: string;
  amountCents: number;
  timeframe: string;
  questionId: string;
  question: string;
  segments: SegmentRecord[];
  transcript: string; // full answer, segments joined in recorded order
  answerSec: number; // total recorded length
  storySec: number; // length of the rendered story clip
  transcriptSource: TranscriptSource;
  ref: RefScore | null;
  video: { mimeType: string; bytes: number; width: number; height: number } | null;
  device: string;
};

export type Audience = "owner" | "seller" | "learner";

export type Contact = { name: string; phone: string; email: string; instagram: string };

export type RoadmapStep = { when: string; title: string; detail: string };

export type Roadmap = {
  audience: Audience;
  stage: string; // short caps label, e.g. "LEAKING LEADS"
  stat: { value: string; label: string }; // the big screenshot number
  headline: string;
  diagnosis: string; // the one thing, specific to their bottleneck
  steps: RoadmapStep[];
  cta: { label: string; message: string };
  generatedBy: "rules" | "llm";
};

export type Lead = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: "partial" | "complete";
  audience: Audience | null;
  answers: Record<string, string | string[]>; // questionId -> option label(s)
  contact: Contact | null;
  roadmap: Roadmap | null;
  source: string; // utm / ref param from the story CTA
  device: string;
};
