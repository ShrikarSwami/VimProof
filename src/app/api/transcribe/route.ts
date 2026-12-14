import { transcribe, whisperEnabled } from "@/lib/transcribe";

export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024; // Vercel functions cap request bodies at ~4.5MB

export async function POST(req: Request) {
  if (!whisperEnabled()) return Response.json({ error: "transcription off" }, { status: 501 });
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "expected multipart form" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) return Response.json({ error: "no file" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "file too big" }, { status: 413 });

  const type = file.type || "audio/webm";
  const ext = type.includes("mp4") || type.includes("m4a") || type.includes("aac") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : "webm";
  try {
    const out = await transcribe(file, `clip.${ext}`);
    return Response.json(out);
  } catch (e) {
    console.error("transcribe failed", e);
    return Response.json({ error: "transcription failed" }, { status: 502 });
  }
}
