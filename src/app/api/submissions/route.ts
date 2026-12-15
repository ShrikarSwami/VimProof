import { cleanName, deviceClass, newId } from "@/lib/format";
import { consentRecord } from "@/lib/legal";
import { getQuestion } from "@/lib/questions";
import { getStore } from "@/lib/store";
import type { SegmentRecord, Submission, TranscriptSource, Word } from "@/lib/types";

const SOURCES: TranscriptSource[] = ["whisper", "browser", "manual", "none"];
const ROLES = ["intro", "answer", "upload"] as const;

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
const num = (v: unknown, min = 0, max = 1e9) => Math.min(max, Math.max(min, Number(v) || 0));

function words(v: unknown): Word[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 3000).map((w) => {
    const o = w as Record<string, unknown>;
    return { w: str(o.w, 60), s: num(o.s, 0, 3600), e: num(o.e, 0, 3600) };
  });
}

function segments(v: unknown): SegmentRecord[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 12).map((x) => {
    const o = x as Record<string, unknown>;
    const role = ROLES.includes(o.role as (typeof ROLES)[number]) ? (o.role as SegmentRecord["role"]) : "answer";
    const source = SOURCES.includes(o.source as TranscriptSource) ? (o.source as TranscriptSource) : "none";
    const q = role === "answer" ? getQuestion(str(o.questionId, 60)) : undefined;
    return {
      role,
      index: num(o.index, 0, 10),
      questionId: q?.id ?? null,
      prompt: q?.text ?? str(o.prompt, 300),
      durationSec: num(o.durationSec, 0, 3600),
      transcript: str(o.transcript, 20000),
      words: words(o.words),
      source,
    };
  });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ error: "bad json" }, { status: 400 });

  const name = cleanName(str(b.name, 60));
  const amountCents = Math.round(num(b.amountCents, 0, 10_000_000_000));
  const segs = segments(b.segments);
  // Playbook + video consent (incl. 13+) is required, and the exact wording is kept with the record.
  if (b.consent !== true) return Response.json({ error: "consent required" }, { status: 422 });
  if (!name || !amountCents || !segs.length) return Response.json({ error: "name, amount and at least one clip are required" }, { status: 422 });

  const questionIds = (Array.isArray(b.questionIds) ? b.questionIds : [])
    .map((id) => getQuestion(str(id, 60))?.id)
    .filter((id): id is string => !!id)
    .slice(0, 5);
  const src = SOURCES.includes(b.transcriptSource as TranscriptSource) ? (b.transcriptSource as TranscriptSource) : "none";
  const v = b.video as Record<string, unknown> | null | undefined;
  const kind = b.deviceType === "laptop" || b.deviceType === "phone" ? b.deviceType : deviceClass(req.headers.get("user-agent"));

  const sub: Submission = {
    id: /^sub_[a-z0-9]{8,24}$/.test(str(b.id, 40)) ? str(b.id, 40) : newId("sub"),
    createdAt: new Date().toISOString(),
    name,
    amountCents,
    timeframe: str(b.timeframe, 20) || "week",
    statsSource: "typed", // only the server can mark stats verified, once real payout data exists
    questionIds,
    segments: segs,
    transcript: segs.map((s) => s.transcript.trim()).filter(Boolean).join(" ").slice(0, 60000),
    answerSec: segs.reduce((a, s) => a + s.durationSec, 0),
    videoSec: num(b.videoSec, 0, 3600),
    transcriptSource: src,
    video: v
      ? {
          mimeType: str(v.mimeType, 60),
          bytes: num(v.bytes),
          width: num(v.width, 0, 8000),
          height: num(v.height, 0, 8000),
          ...(/^sub_[a-z0-9]{8,24}\.(mp4|webm)$/.test(str(v.path, 60)) ? { path: str(v.path, 60) } : {}),
        }
      : null,
    deviceType: kind,
    device: kind, // never the raw user agent
    consent: consentRecord("proof"),
  };

  if (sub.video?.path && !sub.video.path.startsWith(`${sub.id}.`)) delete sub.video.path; // only its own file

  try {
    await getStore().insertSubmission(sub);
  } catch (e) {
    console.error("save submission failed", e);
    return Response.json({ error: "save failed" }, { status: 500 });
  }
  return Response.json({ id: sub.id });
}
