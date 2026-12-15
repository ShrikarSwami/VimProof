import { promises as fs } from "fs";
import path from "path";
import { FileStore, getStore, VIDEO_MAX_BYTES } from "@/lib/store";

// File-store only (local demos and tests). With Supabase, videos go straight to Supabase Storage.

async function locate(id: string) {
  const store = getStore();
  if (!(store instanceof FileStore) || !/^sub_[a-z0-9]{8,24}$/.test(id)) return null;
  for (const ext of ["mp4", "webm"]) {
    const file = store.videoFile(id, ext);
    if (await fs.stat(/* turbopackIgnore: true */ file).then(() => true, () => false)) return { store, file, ext };
  }
  return { store, file: null, ext: "" };
}

export async function PUT(req: Request, ctx: RouteContext<"/api/videos/[id]">) {
  const { id } = await ctx.params;
  const found = await locate(id);
  if (!found || !(await found.store.getSubmission(id))) return Response.json({ error: "not found" }, { status: 404 });
  const mime = (req.headers.get("content-type") ?? "").split(";")[0];
  const ext = mime === "video/webm" ? "webm" : mime === "video/mp4" ? "mp4" : null;
  if (!ext) return Response.json({ error: "bad type" }, { status: 415 });
  const body = Buffer.from(await req.arrayBuffer());
  if (!body.length || body.length > VIDEO_MAX_BYTES) return Response.json({ error: "bad size" }, { status: 413 });
  const file = found.store.videoFile(id, ext);
  await fs.mkdir(/* turbopackIgnore: true */ path.dirname(file), { recursive: true });
  await fs.writeFile(/* turbopackIgnore: true */ file, body);
  return Response.json({ ok: true });
}

export async function GET(_req: Request, ctx: RouteContext<"/api/videos/[id]">) {
  const { id } = await ctx.params;
  const found = await locate(id);
  if (!found?.file) return new Response("not found", { status: 404 });
  const body = await fs.readFile(/* turbopackIgnore: true */ found.file); // runtime data dir, not project files
  return new Response(body, { headers: { "content-type": `video/${found.ext}`, "content-length": String(body.length), "accept-ranges": "none" } });
}
