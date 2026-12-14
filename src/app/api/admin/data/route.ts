import { llmEnabled } from "@/lib/ai";
import { adminPassword, isAdmin } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { whisperEnabled } from "@/lib/transcribe";

export async function GET(req: Request) {
  if (!adminPassword()) return Response.json({ error: "locked" }, { status: 503 });
  if (!isAdmin(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const store = getStore();
  const [submissions, leads] = await Promise.all([store.listSubmissions(), store.listLeads()]);
  return Response.json({
    submissions,
    leads,
    status: { store: store.mode, whisper: whisperEnabled(), llm: llmEnabled() },
  });
}
