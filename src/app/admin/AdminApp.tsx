"use client";
import { useCallback, useEffect, useState } from "react";
import { Btn, Eyebrow, Wordmark } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { QUIZ } from "@/lib/quiz";
import type { Lead, Submission } from "@/lib/types";

type Status = { store: string; whisper: boolean };
type Data = { submissions: Submission[]; leads: Lead[]; status: Status };
type View = "loading" | "login" | "locked" | "ready" | "error";

const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function AdminApp() {
  const [view, setView] = useState<View>("loading");
  const [data, setData] = useState<Data | null>(null);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"proof" | "leads">("proof");
  const [filter, setFilter] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/data", { cache: "no-store" });
      if (r.status === 401) return setView("login");
      if (r.status === 503) return setView("locked");
      if (!r.ok) return setView("error");
      setData(await r.json());
      setView("ready");
    } catch {
      setView("error");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load();
  }, [load]);

  const login = async () => {
    setErr(null);
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }) });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      setErr(j.error || "Wrong password.");
      return;
    }
    setPw("");
    void load();
  };

  // Data deletion requests: permanent, so it asks first and names who.
  const remove = async (kind: "lead" | "submission", id: string, who: string) => {
    if (!confirm(`Delete ${who} for good? This can't be undone.`)) return;
    const r = await fetch(`/api/admin/records?kind=${kind}&id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!r.ok) return alert("Delete failed. Try again.");
    void load();
  };

  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setData(null);
    setView("login");
  };

  if (view === "loading") return <main className="screen items-center justify-center text-white/50">Loading…</main>;

  if (view === "locked" || view === "error" || view === "login") {
    return (
      <main className="screen justify-center">
        <Wordmark className="mx-auto h-10" />
        <Eyebrow className="mt-10 text-center">Admin</Eyebrow>
        {view === "locked" && <p className="mt-4 text-center text-white/75">Admin is locked. Set ADMIN_PASSWORD in your environment and redeploy.</p>}
        {view === "error" && <p className="mt-4 text-center text-white/75">Couldn&rsquo;t load. Refresh to try again.</p>}
        {view === "login" && (
          <form
            className="mt-6 flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              void login();
            }}
          >
            <input className="field" type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" aria-label="Password" />
            {err && <p className="text-proof-red">{err}</p>}
            <button type="submit" className="btn btn-primary" disabled={!pw}>
              Enter
            </button>
          </form>
        )}
      </main>
    );
  }

  if (!data) return null;
  const f = filter.trim().toLowerCase();
  const subs = data.submissions.filter((s) => !f || JSON.stringify([s.name, s.questionIds, s.transcript]).toLowerCase().includes(f));
  const leads = data.leads.filter((l) => !f || JSON.stringify([l.contact, l.audience, l.roadmap?.stage]).toLowerCase().includes(f));
  const complete = data.leads.filter((l) => l.status === "complete").length;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-[960px] px-4 pb-16 pt-[max(env(safe-area-inset-top),16px)] sm:px-8">
      <header className="flex h-16 items-center justify-between border-b border-petal/25">
        <Wordmark className="h-8" />
        <button type="button" onClick={() => void logout()} className="micro text-white/55">
          Log out
        </button>
      </header>

      <div className="mt-6 flex flex-wrap gap-2">
        <Pill ok={data.status.store === "supabase"} label={`DB: ${data.status.store}`} />
        <Pill ok={data.status.whisper} label={`Whisper ${data.status.whisper ? "on" : "off"}`} />
      </div>
      {data.status.store === "file-ephemeral" && (
        <p className="mt-3 border border-proof-red/50 bg-proof-red/10 p-3 text-[16px]">
          No database set. On Vercel this data lives in /tmp and disappears on the next cold start. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
        </p>
      )}

      <div className="mt-8 grid grid-cols-3 gap-3">
        <Stat value={data.submissions.length} label="Proof videos" />
        <Stat value={complete} label="Leads w/ contact" />
        <Stat value={data.leads.length - complete} label="Quiz drop-offs" />
      </div>
      {data.submissions.length > 0 && (
        <p className="micro mt-3 text-white/55" data-testid="device-split">
          Recorded on: {data.submissions.filter((s) => s.deviceType === "phone").length} phone · {data.submissions.filter((s) => s.deviceType === "laptop").length} laptop
        </p>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-2">
        <Tab on={tab === "proof"} onClick={() => setTab("proof")}>
          Proof ({data.submissions.length})
        </Tab>
        <Tab on={tab === "leads"} onClick={() => setTab("leads")}>
          Leads ({data.leads.length})
        </Tab>
        <input className="ml-auto w-full border border-petal/25 bg-black/25 px-3 py-2 text-[16px] outline-none focus:border-petal sm:w-64" placeholder="Search" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {tab === "proof" ? (
          <>
            <Export href="/api/admin/export?kind=submissions&format=csv">CSV</Export>
            <Export href="/api/admin/export?kind=submissions&format=json">JSON</Export>
            <Export href="/api/admin/export?kind=playbook&format=csv">Playbook CSV</Export>
            <Export href="/api/admin/export?kind=playbook">Playbook JSONL</Export>
          </>
        ) : (
          <>
            <Export href="/api/admin/export?kind=leads&format=csv">CSV</Export>
            <Export href="/api/admin/export?kind=leads&format=json">JSON</Export>
          </>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-3" data-testid={tab === "proof" ? "subs" : "leads"}>
        {tab === "proof" && subs.length === 0 && <Empty>No proof yet. Share /proof with the team.</Empty>}
        {tab === "leads" && leads.length === 0 && <Empty>No leads yet. Put /quiz in the story link.</Empty>}

        {tab === "proof" &&
          subs.map((s) => (
            <details key={s.id} className="border border-petal/20 bg-black/20">
              <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-4 gap-y-1 p-4">
                <span className="impact text-[clamp(16px,5.2vw,26px)] text-petal">{formatMoney(s.amountCents)}</span>
                <span className="text-[19px] font-semibold">{s.name}</span>
                <span className="micro text-white/50">{s.timeframe}</span>
                <span className="micro ml-auto text-white/50">
                  {when(s.createdAt)} · {Math.round(s.answerSec)}s · {s.transcriptSource}
                </span>
              </summary>
              <div className="border-t border-petal/15 p-4 text-[16px]">
                <p className="micro text-white/50">
                  {s.segments.length} clips · {s.deviceType === "laptop" ? "laptop" : s.deviceType === "phone" ? "phone" : "device ?"} · {s.statsSource === "typed" ? "stats typed by rep (demo)" : "stats verified"}
                </p>
                <div className="mt-4 flex flex-col gap-3">
                  {s.segments.map((g, i) => (
                    <div key={i}>
                      <p className="micro text-white/50">
                        {g.role === "intro" ? "Intro" : g.role === "upload" ? "Upload" : `Q${g.index}`} · {Math.round(g.durationSec)}s · {g.source} — {g.prompt}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-white/85">{g.transcript || <span className="text-white/60">(no transcript)</span>}</p>
                    </div>
                  ))}
                </div>
                <DeleteBtn onClick={() => void remove("submission", s.id, s.name)} />
              </div>
            </details>
          ))}

        {tab === "leads" &&
          leads.map((l) => (
            <details key={l.id} className="border border-petal/20 bg-black/20">
              <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-4 gap-y-1 p-4">
                <span className={`micro px-2 py-1 ${l.status === "complete" ? "bg-petal text-prussian" : "border border-white/25 text-white/60"}`}>{l.status}</span>
                <span className="text-[19px] font-semibold">{l.contact?.name || "Anonymous"}</span>
                <span className="micro text-white/55">{l.audience}</span>
                {l.roadmap && <span className="impact text-[20px] text-petal">{l.roadmap.stat.value}</span>}
                <span className="micro ml-auto text-white/50">
                  {when(l.updatedAt)} · {Object.keys(l.answers).length} answers
                </span>
              </summary>
              <div className="border-t border-petal/15 p-4 text-[16px]">
                {l.contact && (
                  <p className="text-white/85">
                    {[l.contact.phone, l.contact.email, l.contact.instagram].filter(Boolean).join(" · ")}
                  </p>
                )}
                {l.source && <p className="micro mt-1 text-white/50">source: {l.source}</p>}
                {l.consent && <p className="micro mt-1 text-white/50">consent: {when(l.consent.at)} · v{l.consent.version}</p>}
                <DeleteBtn onClick={() => void remove("lead", l.id, l.contact?.name || "this lead")} />
                {l.roadmap && (
                  <div className="mt-3 text-white/80">
                    <p className="heading text-[22px]">
                      {l.roadmap.stage} · {l.roadmap.headline}
                    </p>
                    <p className="mt-1">{l.roadmap.diagnosis}</p>
                    <p className="micro mt-1 text-white/60">by {l.roadmap.generatedBy}</p>
                  </div>
                )}
                {l.audience && (
                  <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                    {QUIZ[l.audience].map((q) =>
                      l.answers[q.id] === undefined ? null : (
                        <div key={q.id}>
                          <dt className="micro text-white/60">{q.q}</dt>
                          <dd>{Array.isArray(l.answers[q.id]) ? (l.answers[q.id] as string[]).join(", ") : (l.answers[q.id] as string)}</dd>
                        </div>
                      ),
                    )}
                  </dl>
                )}
              </div>
            </details>
          ))}
      </div>
      <div className="mt-10 max-w-xs">
        <Btn variant="ghost" onClick={() => void load()}>
          Refresh
        </Btn>
      </div>
    </main>
  );
}

function Pill({ ok, label }: { ok: boolean; label: string }) {
  return <span className={`micro px-3 py-2 ${ok ? "border border-petal/60 text-petal" : "border border-white/20 text-white/55"}`}>{label}</span>;
}
function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="border border-petal/20 bg-black/20 p-4">
      <p className="impact text-[clamp(24px,8vw,40px)] text-petal">{value}</p>
      <p className="micro mt-1 text-white/55">{label}</p>
    </div>
  );
}
function Tab({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`heading px-4 py-2 text-[20px] tracking-[0.12em] ${on ? "bg-petal text-prussian" : "border border-petal/30 text-petal"}`}>
      {children}
    </button>
  );
}
function Export({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} download className="micro border border-petal/40 px-3 py-2 text-petal">
      ↓ {children}
    </a>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="italic-sub border border-dashed border-petal/20 p-6 text-center text-white/55">{children}</p>;
}

function DeleteBtn({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="micro mt-4 min-h-11 border border-proof-red/60 px-4 text-proof-red">
      Delete (data request)
    </button>
  );
}
