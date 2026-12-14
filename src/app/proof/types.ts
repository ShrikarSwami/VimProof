import type { SegmentRole, TranscriptSource, Word } from "@/lib/types";

export type ClientConfig = { whisper: boolean; llm: boolean; store: string; bookingUrl: string };

export type ClientTake = {
  id: string;
  role: SegmentRole;
  index: number;
  prompt: string;
  blob: Blob;
  mime: string;
  durationSec: number;
  transcript: string;
  words: Word[];
  source: TranscriptSource;
  status: "pending" | "done";
  inStory: boolean;
};

/** Edit order for the story: hook first, then everything else as recorded. */
export function editOrder(takes: ClientTake[]): ClientTake[] {
  return [...takes.filter((t) => t.role === "hook"), ...takes.filter((t) => t.role !== "hook")];
}
