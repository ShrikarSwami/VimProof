// CSV / JSON / JSONL exports for admin. Playbook = one JSON line per answer, ready for training or RAG.
import { QUIZ } from "./quiz";
import { getQuestion } from "./questions";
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
    stats_source: s.statsSource,
    device_type: s.deviceType ?? "",
    question_ids: s.questionIds,
    clips: s.segments.length,
    answer_sec: Math.round(s.answerSec),
    video_sec: Math.round(s.videoSec),
    transcript_source: s.transcriptSource,
    intro: s.segments.find((g) => g.role === "intro")?.transcript ?? "",
    transcript: s.transcript,
  }));
}

/** Playbook rows: one per answer, with the question it answers. Intro clips are left out. */
export function answerRows(subs: Submission[]) {
  const rows: Record<string, unknown>[] = [];
  for (const s of subs) {
    for (const g of s.segments) {
      if (g.role === "intro" || !g.transcript.trim()) continue;
      rows.push({
        submission_id: s.id,
        rep: s.name,
        date: s.createdAt.slice(0, 10),
        position: g.index,
        question_id: g.questionId ?? "",
        question: (g.questionId && getQuestion(g.questionId)?.text) || g.prompt,
        tested_question: g.questionId ? (getQuestion(g.questionId)?.tested ?? false) : false,
        answer: g.transcript,
        seconds: Math.round(g.durationSec),
        transcript_source: g.source,
      });
    }
  }
  return rows;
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

/** Sales playbook training data: JSONL, one line per answer. */
export function playbookJsonl(subs: Submission[]): string {
  const lines = answerRows(subs).map((r) => JSON.stringify(r));
  return lines.join("\n") + (lines.length ? "\n" : "");
}
