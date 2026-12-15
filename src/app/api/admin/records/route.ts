import { adminPassword, isAdmin } from "@/lib/auth";
import { getStore } from "@/lib/store";

const LEAD_ID = /^lead_[a-z0-9]{8,24}$/;
const SUB_ID = /^sub_[a-z0-9]{8,24}$/;

/** Only our own admin page may call this: a request from another site is refused even if it carries the cookie. */
function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  return !origin || origin === new URL(req.url).origin;
}

// Data deletion requests. DELETE /api/admin/records?kind=lead|submission&id=...  Admin only, permanent.
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  if (!adminPassword()) return Response.json({ error: "locked" }, { status: 503 });
  if (!isAdmin(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind");
  const id = url.searchParams.get("id") ?? "";
  const store = getStore();
  try {
    if (kind === "lead" && LEAD_ID.test(id)) return Response.json({ deleted: await store.deleteLead(id) });
    if (kind === "submission" && SUB_ID.test(id)) return Response.json({ deleted: await store.deleteSubmission(id) });
  } catch (e) {
    console.error("delete failed", e);
    return Response.json({ error: "delete failed" }, { status: 500 });
  }
  return Response.json({ error: "kind must be lead or submission, with a valid id" }, { status: 400 });
}
