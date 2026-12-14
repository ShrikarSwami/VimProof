import { sanitizeAnswers } from "@/lib/quiz";
import { getStore } from "@/lib/store";

// Saves answers as they come in (one call per question). Completed leads are not overwritten.
export async function PATCH(req: Request, ctx: RouteContext<"/api/leads/[id]">) {
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const store = getStore();
  const lead = await store.getLead(id).catch(() => null);
  if (!lead || !lead.audience) return Response.json({ error: "not found" }, { status: 404 });
  if (lead.status === "complete") return Response.json({ ok: true });
  lead.answers = { ...lead.answers, ...sanitizeAnswers(lead.audience, b?.answers) };
  lead.updatedAt = new Date().toISOString();
  try {
    await store.upsertLead(lead);
  } catch (e) {
    console.error("update lead failed", e);
    return Response.json({ error: "save failed" }, { status: 500 });
  }
  return Response.json({ ok: true, answered: Object.keys(lead.answers).length });
}
