import type { SegmentRole, TranscriptSource, Word } from "@/lib/types";

export type ClientConfig = { whisper: boolean; store: string; bookingUrl: string };

export type ClientTake = {
  id: string;
  role: SegmentRole;
  index: number; // 0 = intro, 1-5 = question position
  questionId: string | null;
  prompt: string;
  blob: Blob;
  mime: string;
  durationSec: number;
  fit?: boolean; // "Full frame": whole camera picture, blurred fill behind it, nothing cut
  aspect?: number; // camera width / height
  zoom?: number; // digital zoom (1 = none), used where the phone has no hardware zoom
  transcript: string;
  words: Word[];
  originalWords?: Word[]; // keep recognition times intact across keystrokes
  source: TranscriptSource;
  status: "pending" | "done";
};

export const clipLabel = (t: Pick<ClientTake, "role" | "index">) =>
  t.role === "intro" ? "Intro" : t.role === "upload" ? "Your video" : `Question ${t.index}`;
