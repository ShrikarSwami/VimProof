import { refineRoadmap } from "@/lib/ai";
import { cleanHandle, cleanName, cleanPhone, isEmail } from "@/lib/format";
import { QUIZ, sanitizeAnswers } from "@/lib/quiz";
import { rulesRoadmap } from "@/lib/roadmap";
import { getStore } from "@/lib/store";

export const maxDuration = 60;

// Contact in, roadmap out. The contact is the lead, so it's saved before the roadmap is generated.
export async function POST(req: Request, ctx: RouteContext<"/api/leads/[id]/roadmap">) {
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const store = getStore();
  const lead = await store.getLead(id).catch(() => null);
  if (!lead || !lead.audience) return Response.json({ error: "not found" }, { status: 404 });

  const c = (b?.contact ?? {}) as Record<string, unknown>;
  const contact = {
    name: cleanName(String(c.name ?? "")),
    phone: cleanPhone(String(c.phone ?? "")),
    email: isEmail(String(c.email ?? "")) ? String(c.email).trim().toLowerCase() : "",
    instagram: cleanHandle(String(c.instagram ?? "")),
  };
  if (!contact.name || (!contact.email && contact.phone.length < 11)) {
    return Response.json({ error: "Name plus a phone or email." }, { status: 422 });
  }

  lead.answers = { ...lead.answers, ...sanitizeAnswers(lead.audience, b?.answers) };
  lead.contact = contact;
  lead.updatedAt = new Date().toISOString();
  await store.upsertLead(lead);

  const draft = rulesRoadmap(lead.audience, lead.answers);
  let roadmap = draft;
  try {
    roadmap = (await refineRoadmap(lead.audience, QUIZ[lead.audience], lead.answers, draft)) ?? draft;
  } catch (e) {
    console.error("llm roadmap failed, using rules", e);
  }

  lead.roadmap = roadmap;
  lead.status = "complete";
  lead.updatedAt = new Date().toISOString();
  try {
    await store.upsertLead(lead);
  } catch (e) {
    console.error("save roadmap failed", e);
  }
  return Response.json({ roadmap });
}
