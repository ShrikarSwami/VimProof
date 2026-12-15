import { getStore, VIDEO_MAX_BYTES } from "@/lib/store";

const MIMES = ["video/mp4", "video/webm"];

// Hands the browser a one-time place to upload the finished video. The browser sends the file
// straight to storage (Supabase), so big videos never pass through a serverless function.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = String(b?.id ?? "");
  const mime = String(b?.mime ?? "").split(";")[0];
  const bytes = Number(b?.bytes) || 0;
  if (!/^sub_[a-z0-9]{8,24}$/.test(id) || !MIMES.includes(mime)) return Response.json({ error: "bad request" }, { status: 400 });
  if (bytes <= 0 || bytes > VIDEO_MAX_BYTES) return Response.json({ error: "too big" }, { status: 413 });
  const store = getStore();
  // Only for a saved submission, so this can't be used as free file hosting.
  const sub = await store.getSubmission(id).catch(() => null);
  if (!sub) return Response.json({ error: "not found" }, { status: 404 });
  try {
    return Response.json(await store.videoTarget(id, mime));
  } catch (e) {
    console.error("video target failed", e); // usually: the videos bucket isn't created yet (rerun schema.sql)
    return Response.json({ error: "video storage unavailable" }, { status: 503 });
  }
}
