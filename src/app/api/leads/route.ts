import { newId } from "@/lib/format";
import { isAudience } from "@/lib/quiz";
import { getStore } from "@/lib/store";
import type { Lead } from "@/lib/types";

// Starts a lead the moment someone picks an audience, so half-finished quizzes are still data.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || !isAudience(b.audience)) return Response.json({ error: "audience required" }, { status: 422 });
  const now = new Date().toISOString();
  const lead: Lead = {
    id: newId("lead"),
    createdAt: now,
    updatedAt: now,
    status: "partial",
    audience: b.audience,
    answers: {},
    contact: null,
    roadmap: null,
    source: String(b.source ?? "").slice(0, 120),
    device: String(req.headers.get("user-agent") ?? "").slice(0, 300),
  };
  try {
    await getStore().upsertLead(lead);
  } catch (e) {
    console.error("create lead failed", e);
    return Response.json({ error: "save failed" }, { status: 500 });
  }
  return Response.json({ id: lead.id });
}
