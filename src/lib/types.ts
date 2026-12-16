// Shared record shapes. These are the structured outputs: what lands in the DB and the exports.
import type { ConsentRecord } from "./legal";

export type Word = { w: string; s: number; e: number }; // word, start sec, end sec (segment-relative)

// intro = "Hey, I'm X, I've been at Valon Marqs for Y". answer = one of the 5 questions. upload = demo fallback.
export type SegmentRole = "intro" | "answer" | "upload";

export type TranscriptSource = "whisper" | "browser" | "manual" | "none";

export type SegmentRecord = {
  role: SegmentRole;
  index: number; // 0 = intro, 1-5 = answer order
  questionId: string | null;
  prompt: string; // what was on screen
  durationSec: number;
  transcript: string;
  words: Word[];
  source: TranscriptSource;
};

export type Submission = {
  id: string;
  createdAt: string;
  name: string;
  amountCents: number; // demo: typed by the rep. Later: pulled from real payout data.
  timeframe: string;
  statsSource: "typed" | "verified";
  questionIds: string[]; // the 5 this rep got, in order
  segments: SegmentRecord[];
  transcript: string; // all segments joined in order
  answerSec: number; // total recorded length
  videoSec: number; // length of the rendered full cut
  transcriptSource: TranscriptSource;
  video: { mimeType: string; bytes: number; width: number; height: number; path?: string } | null; // path: stored file, if uploaded
  deviceType: "phone" | "laptop"; // what they recorded on
  device: string; // "phone" | "laptop" (older records hold a raw user agent; we no longer store it)
  consent?: ConsentRecord; // what the rep agreed to, and when (missing on records from before Dec 15, 2026)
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
  generatedBy: "rules";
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
  device: string; // "phone" | "laptop" (older records hold a raw user agent; we no longer store it)
  consent?: ConsentRecord; // set with the contact, before the roadmap is shown
};
