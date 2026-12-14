import { adminPassword, checkPassword, makeToken, sessionCookie } from "@/lib/auth";

export async function POST(req: Request) {
  if (!adminPassword()) return Response.json({ error: "Set ADMIN_PASSWORD to open admin." }, { status: 503 });
  const b = (await req.json().catch(() => null)) as { password?: string } | null;
  if (!b?.password || !checkPassword(b.password)) {
    await new Promise((r) => setTimeout(r, 400)); // slow down guessing
    return Response.json({ error: "Wrong password." }, { status: 401 });
  }
  const secure = new URL(req.url).protocol === "https:";
  return new Response(JSON.stringify({ ok: true }), {
    headers: { "content-type": "application/json", "set-cookie": sessionCookie(makeToken(), secure) },
  });
}
