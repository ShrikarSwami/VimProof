// Messy in, clean out. Shared by client and server.

/** "$2.5k", "2,500", "2500.75", "3K" -> cents. Returns null if there's no usable number. */
export function parseAmountToCents(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/[\s$,]/g, "");
  const m = s.match(/^(\d+(?:\.\d+)?)(k|m)?$/);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (m[2] === "k") n *= 1_000;
  if (m[2] === "m") n *= 1_000_000;
  if (!isFinite(n) || n <= 0 || n > 100_000_000) return null;
  return Math.round(n * 100);
}

/** Proof style: whole dollars, comma, no cents. "$16,137". */
export function formatMoney(cents: number): string {
  const dollars = Math.round(cents / 100);
  return "$" + dollars.toLocaleString("en-US");
}

/** Proof card pay-period line, e.g. "12/8 – 12/14/26" for a week ending today. */
export function payPeriod(timeframe: string, end = new Date()): string {
  const days: Record<string, number> = { today: 0, week: 6, month: 29, season: 89 };
  const span = days[timeframe] ?? 6;
  const start = new Date(end);
  start.setDate(end.getDate() - span);
  const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
  const yy = String(end.getFullYear()).slice(-2);
  return span === 0 ? `${md(end)}/${yy}` : `${md(start)} – ${md(end)}/${yy}`;
}

export const TIMEFRAMES = [
  { id: "today", label: "Today", line: "one day of work" },
  { id: "week", label: "This week", line: "one week of work" },
  { id: "month", label: "This month", line: "one month of work" },
  { id: "season", label: "This season", line: "one season of work" },
] as const;

export function timeframeLine(id: string): string {
  return TIMEFRAMES.find((t) => t.id === id)?.line ?? "one week of work";
}

export function cleanName(input: string): string {
  return input
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .split(" ")
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p))
    .join(" ");
}

/** Leftover test entries (e.g. "TEST Bucket Check - Delete Me") must never carry into the form. */
export function isTestName(input: string): boolean {
  const t = input.trim();
  return /^test\b/i.test(t) || /delete me/i.test(t);
}

export function cleanPhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return digits ? `+${digits}` : "";
}

export function isEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.trim());
}

export function cleanHandle(input: string): string {
  const h = input.trim().replace(/^@+/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, "");
  return h ? `@${h.toLowerCase()}` : "";
}

export function newId(prefix: string): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : Math.random().toString(36).slice(2, 18);
  return `${prefix}_${rnd}`;
}

/** Phone or laptop from a user agent. Records keep only this, never the raw user agent (data minimization). */
export function deviceClass(ua: string | null | undefined): "phone" | "laptop" {
  return /Mobi|Android|iPhone|iPad|iPod/i.test(ua ?? "") ? "phone" : "laptop";
}
