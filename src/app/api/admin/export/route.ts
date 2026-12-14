import { isAdmin } from "@/lib/auth";
import { answerRows, leadRows, playbookJsonl, submissionRows, toCsv } from "@/lib/exporters";
import { getStore } from "@/lib/store";

// /api/admin/export?kind=submissions|leads|playbook&format=csv|json  (playbook: JSONL by default, format=csv for one row per answer)
export async function GET(req: Request) {
  if (!isAdmin(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind");
  const format = url.searchParams.get("format") === "json" ? "json" : "csv";
  const store = getStore();
  const day = new Date().toISOString().slice(0, 10);

  const file = (body: string, type: string, name: string) =>
    new Response(body, {
      headers: {
        "content-type": `${type}; charset=utf-8`,
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "no-store",
      },
    });

  if (kind === "submissions") {
    const subs = await store.listSubmissions();
    return format === "json"
      ? file(JSON.stringify(subs, null, 2), "application/json", `vimproof-submissions-${day}.json`)
      : file(toCsv(submissionRows(subs)), "text/csv", `vimproof-submissions-${day}.csv`);
  }
  if (kind === "leads") {
    const leads = await store.listLeads();
    return format === "json"
      ? file(JSON.stringify(leads, null, 2), "application/json", `vimproof-leads-${day}.json`)
      : file(toCsv(leadRows(leads)), "text/csv", `vimproof-leads-${day}.csv`);
  }
  if (kind === "playbook") {
    const subs = await store.listSubmissions();
    return format === "csv" && url.searchParams.has("format")
      ? file(toCsv(answerRows(subs)), "text/csv", `vimproof-playbook-${day}.csv`)
      : file(playbookJsonl(subs), "application/x-ndjson", `vimproof-playbook-${day}.jsonl`);
  }
  return Response.json({ error: "kind must be submissions, leads or playbook" }, { status: 400 });
}
