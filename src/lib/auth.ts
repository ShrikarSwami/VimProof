// Admin password gate. Cookie = issuedAt.signature, HMAC-SHA256 keyed off ADMIN_PASSWORD,
// so changing the password logs everyone out.
import { createHmac, timingSafeEqual } from "crypto";

export const ADMIN_COOKIE = "vp_admin";
const MAX_AGE_SEC = 60 * 60 * 24 * 14;

/** Production with no ADMIN_PASSWORD = admin locked. Local dev falls back to "vimproof". */
export function adminPassword(): string | null {
  const pw = process.env.ADMIN_PASSWORD;
  if (pw) return pw;
  return process.env.NODE_ENV === "production" ? null : "vimproof";
}

function sign(payload: string, pw: string) {
  return createHmac("sha256", `vimproof-admin:${pw}`).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function checkPassword(input: string): boolean {
  const pw = adminPassword();
  return pw !== null && safeEqual(input, pw);
}

export function makeToken(): string {
  const pw = adminPassword();
  if (!pw) throw new Error("ADMIN_PASSWORD not set");
  const issued = String(Math.floor(Date.now() / 1000));
  return `${issued}.${sign(issued, pw)}`;
}

export function verifyToken(token: string | undefined): boolean {
  const pw = adminPassword();
  if (!pw || !token) return false;
  const [issued, sig] = token.split(".");
  if (!issued || !sig) return false;
  const age = Math.floor(Date.now() / 1000) - Number(issued);
  if (!Number.isFinite(age) || age < 0 || age > MAX_AGE_SEC) return false;
  return safeEqual(sig, sign(issued, pw));
}

export function cookieFromRequest(req: Request): string | undefined {
  const raw = req.headers.get("cookie") ?? "";
  const hit = raw.split(/;\s*/).find((c) => c.startsWith(`${ADMIN_COOKIE}=`));
  return hit ? decodeURIComponent(hit.slice(ADMIN_COOKIE.length + 1)) : undefined;
}

export function isAdmin(req: Request): boolean {
  return verifyToken(cookieFromRequest(req));
}

export function sessionCookie(token: string, secure: boolean): string {
  return `${ADMIN_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_SEC}${secure ? "; Secure" : ""}`;
}

export function clearCookie(): string {
  return `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
