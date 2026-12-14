import { llmEnabled, refFollowups, refScore, type RefInput } from "@/lib/ai";

export const maxDuration = 60;

function parseInput(body: unknown): RefInput | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (typeof b.question !== "string" || !Array.isArray(b.clips)) return null;
  const clips = (b.clips as unknown[])
    .slice(0, 8)
    .map((c) => c as Record<string, unknown>)
    .map((c) => ({
      label: String(c.label ?? "clip").slice(0, 40),
      transcript: String(c.transcript ?? "").slice(0, 6000),
      seconds: Number(c.seconds) || 0,
    }));
  return {
    question: b.question.slice(0, 300),
    cues: Array.isArray(b.cues) ? (b.cues as unknown[]).slice(0, 6).map((c) => String(c).slice(0, 200)) : [],
    clips,
    totalSec: Number(b.totalSec) || clips.reduce((a, c) => a + c.seconds, 0),
  };
}

export async function POST(req: Request) {
  if (!llmEnabled()) return Response.json({ error: "ref off" }, { status: 501 });
  const body = await req.json().catch(() => null);
  const input = parseInput(body?.input);
  if (!input || (body.mode !== "followup" && body.mode !== "score")) {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  if (!input.clips.some((c) => c.transcript.trim())) return Response.json({ error: "no transcript" }, { status: 422 });
  try {
    const out = body.mode === "followup" ? await refFollowups(input) : await refScore(input);
    if (!out) return Response.json({ error: "no result" }, { status: 502 });
    return Response.json(out);
  } catch (e) {
    console.error("ref failed", e);
    return Response.json({ error: "ref failed" }, { status: 502 });
  }
}
