// Storage: Supabase when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set, otherwise a JSON file.
// The file store is for local demos. On Vercel it lives in /tmp, which is wiped on cold starts.
import { promises as fs } from "fs";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Lead, Submission } from "./types";

export type StoreMode = "supabase" | "file" | "file-ephemeral";

export interface Store {
  mode: StoreMode;
  insertSubmission(s: Submission): Promise<void>;
  listSubmissions(): Promise<Submission[]>;
  upsertLead(l: Lead): Promise<void>;
  getLead(id: string): Promise<Lead | null>;
  listLeads(): Promise<Lead[]>;
}

// ---------- file ----------

type FileDb = { submissions: Submission[]; leads: Lead[] };

function dataDir(): { dir: string; ephemeral: boolean } {
  if (process.env.DATA_DIR) return { dir: process.env.DATA_DIR, ephemeral: false };
  if (process.env.VERCEL) return { dir: "/tmp/vimproof", ephemeral: true };
  return { dir: path.join(process.cwd(), ".data"), ephemeral: false };
}

class FileStore implements Store {
  mode: StoreMode;
  private file: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    const { dir, ephemeral } = dataDir();
    this.file = path.join(dir, "db.json");
    this.mode = ephemeral ? "file-ephemeral" : "file";
  }

  private async read(): Promise<FileDb> {
    try {
      const raw = await fs.readFile(this.file, "utf8");
      const db = JSON.parse(raw) as Partial<FileDb>;
      return { submissions: db.submissions ?? [], leads: db.leads ?? [] };
    } catch {
      return { submissions: [], leads: [] };
    }
  }

  private async write(db: FileDb) {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2));
    await fs.rename(tmp, this.file);
  }

  // Serialize writes so two requests can't clobber each other in one process.
  private mutate(fn: (db: FileDb) => void): Promise<void> {
    const run = this.queue.then(async () => {
      const db = await this.read();
      fn(db);
      await this.write(db);
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  insertSubmission(s: Submission) {
    return this.mutate((db) => {
      db.submissions = db.submissions.filter((x) => x.id !== s.id);
      db.submissions.push(s);
    });
  }
  async listSubmissions() {
    const db = await this.read();
    return [...db.submissions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  upsertLead(l: Lead) {
    return this.mutate((db) => {
      db.leads = db.leads.filter((x) => x.id !== l.id);
      db.leads.push(l);
    });
  }
  async getLead(id: string) {
    const db = await this.read();
    return db.leads.find((l) => l.id === id) ?? null;
  }
  async listLeads() {
    const db = await this.read();
    return [...db.leads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}

// ---------- supabase ----------
// Tables: see supabase/schema.sql. Key fields are real columns (filterable in the Supabase UI),
// the full record also sits in `data` jsonb so nothing is lost.

export class SupabaseStore implements Store {
  mode: StoreMode = "supabase";
  constructor(private db: SupabaseClient) {}

  async insertSubmission(s: Submission) {
    const row = {
      id: s.id,
      created_at: s.createdAt,
      name: s.name,
      amount_cents: s.amountCents,
      timeframe: s.timeframe,
      question_ids: s.questionIds,
      transcript: s.transcript,
      answer_sec: s.answerSec,
      device_type: s.deviceType,
      data: s,
    };
    let { error } = await this.db.from("submissions").upsert(row);
    // A project set up with an older schema.sql has no device_type column. Save anyway (it's still
    // in `data`); rerunning schema.sql adds the column.
    if (error && /device_type/.test(error.message)) {
      const { device_type: _skip, ...rest } = row; // eslint-disable-line @typescript-eslint/no-unused-vars
      ({ error } = await this.db.from("submissions").upsert(rest));
    }
    if (error) throw new Error(`supabase submissions: ${error.message}`);
    // Playbook rows: one per answer, queryable by question in the Supabase UI.
    const rows = s.segments.map((g, i) => ({
      id: `${s.id}_${i}`,
      submission_id: s.id,
      created_at: s.createdAt,
      rep: s.name,
      role: g.role,
      position: g.index,
      question_id: g.questionId,
      prompt: g.prompt,
      transcript: g.transcript,
      seconds: g.durationSec,
      transcript_source: g.source,
    }));
    if (rows.length) {
      const res = await this.db.from("answers").upsert(rows);
      if (res.error) throw new Error(`supabase answers: ${res.error.message}`);
    }
  }
  async listSubmissions() {
    const { data, error } = await this.db
      .from("submissions")
      .select("data")
      .order("created_at", { ascending: false })
      .limit(5000);
    if (error) throw new Error(`supabase submissions: ${error.message}`);
    return (data ?? []).map((r) => r.data as Submission);
  }
  async upsertLead(l: Lead) {
    const { error } = await this.db.from("leads").upsert({
      id: l.id,
      created_at: l.createdAt,
      updated_at: l.updatedAt,
      status: l.status,
      audience: l.audience,
      name: l.contact?.name ?? null,
      phone: l.contact?.phone ?? null,
      email: l.contact?.email ?? null,
      instagram: l.contact?.instagram ?? null,
      answers: l.answers,
      roadmap: l.roadmap,
      data: l,
    });
    if (error) throw new Error(`supabase leads: ${error.message}`);
  }
  async getLead(id: string) {
    const { data, error } = await this.db.from("leads").select("data").eq("id", id).maybeSingle();
    if (error) throw new Error(`supabase leads: ${error.message}`);
    return (data?.data as Lead) ?? null;
  }
  async listLeads() {
    const { data, error } = await this.db
      .from("leads")
      .select("data")
      .order("updated_at", { ascending: false })
      .limit(5000);
    if (error) throw new Error(`supabase leads: ${error.message}`);
    return (data ?? []).map((r) => r.data as Lead);
  }
}

let store: Store | null = null;

export function getStore(): Store {
  if (store) return store;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  store =
    url && key
      ? new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }))
      : new FileStore();
  return store;
}
