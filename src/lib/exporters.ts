// CSV / JSON / JSONL exports for admin. Playbook = one JSON line per answer, ready for training or RAG.
import { QUIZ } from "./quiz";
import type { Lead, Submission } from "./types";
import { formatMoney } from "./format";

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = Array.isArray(v) ? v.join(" | ") : typeof v === "object" ? JSON.stringify(v) : String(v);
  // Block spreadsheet formula injection from user-typed fields.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Array.from(rows.reduce((set, r) => (Object.keys(r).forEach((k) => set.add(k)), set), new Set<string>()));
  return [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";
}

export function submissionRows(subs: Submission[]) {
  return subs.map((s) => ({
    id: s.id,
    created_at: s.createdAt,
    name: s.name,
    amount: formatMoney(s.amountCents),
    amount_cents: s.amountCents,
    timeframe: s.timeframe,
    question_id: s.questionId,
    question: s.question,
    answer_sec: Math.round(s.answerSec),
    story_sec: Math.round(s.storySec),
    transcript_source: s.transcriptSource,
    ref_total: s.ref?.total ?? "",
    ref_blame: s.ref?.blame ?? "",
    best_line: s.ref?.best_line ?? "",
    play: s.ref?.play ?? "",
    transcript: s.transcript,
  }));
}

export function leadRows(leads: Lead[]) {
  const allQs = new Map<string, string>();
  for (const aud of Object.keys(QUIZ) as (keyof typeof QUIZ)[]) {
    for (const q of QUIZ[aud]) allQs.set(`${aud}.${q.id}`, q.q);
  }
  return leads.map((l) => {
    const row: Record<string, unknown> = {
      id: l.id,
      created_at: l.createdAt,
      updated_at: l.updatedAt,
      status: l.status,
      audience: l.audience ?? "",
      name: l.contact?.name ?? "",
      phone: l.contact?.phone ?? "",
      email: l.contact?.email ?? "",
      instagram: l.contact?.instagram ?? "",
      source: l.source,
      answered: Object.keys(l.answers).length,
      roadmap_stage: l.roadmap?.stage ?? "",
      roadmap_stat: l.roadmap ? `${l.roadmap.stat.value} ${l.roadmap.stat.label}` : "",
      roadmap_by: l.roadmap?.generatedBy ?? "",
    };
    if (l.audience) for (const q of QUIZ[l.audience]) row[`${l.audience}.${q.id}`] = l.answers[q.id] ?? "";
    return row;
  });
}

/** Sales playbook training data: one line per recorded segment, with its context. */
export function playbookJsonl(subs: Submission[]): string {
  const lines: string[] = [];
  for (const s of subs) {
    for (const seg of s.segments) {
      if (!seg.transcript.trim()) continue;
      lines.push(
        JSON.stringify({
          submission_id: s.id,
          rep: s.name,
          date: s.createdAt.slice(0, 10),
          question_id: s.questionId,
          question: s.question,
          segment: `${seg.role}${seg.role === "hook" ? "" : ` ${seg.index}`}`,
          prompt: seg.prompt,
          answer: seg.transcript,
          seconds: Math.round(seg.durationSec),
          transcript_source: seg.source,
          ref_total: s.ref?.total ?? null,
          best_line: s.ref?.best_line ?? null,
          play: s.ref?.play ?? null,
          hedged_quotes: s.ref?.hedged_quotes ?? [],
        }),
      );
    }
  }
  return lines.join("\n") + (lines.length ? "\n" : "");
}
