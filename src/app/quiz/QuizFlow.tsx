"use client";
// Lead magnet: hook -> audience -> 19 taps -> teaser -> contact (the gate) -> roadmap.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bracketed, Btn, Eyebrow, Hairline, Progress, Spear, TopBar, Wordmark } from "@/components/ui";
import { AUDIENCES, QUIZ, TOTAL_STEPS } from "@/lib/quiz";
import { rulesRoadmap } from "@/lib/roadmap";
import { cleanName, cleanPhone, isEmail } from "@/lib/format";
import type { Audience, Roadmap } from "@/lib/types";
import { CONSENT } from "@/lib/legal";
import { LegalLinks } from "@/components/legal";
import StorageNotice from "@/components/StorageNotice";

type Phase = "hook" | "audience" | "q" | "teaser" | "roadmap";
type Answers = Record<string, string | string[]>;

export default function QuizFlow() {
  const [phase, setPhase] = useState<Phase>("hook");
  const [audience, setAudience] = useState<Audience | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [leadId, setLeadId] = useState<string | null>(null);
  const [contact, setContact] = useState({ name: "", phone: "", email: "", instagram: "" });
  const [agreed, setAgreed] = useState(false); // contact consent, never pre-ticked
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null);
  const [bookingUrl, setBookingUrl] = useState("https://ig.me/m/valonmarqs");
  const source = useRef("");
  const leadPromise = useRef<Promise<string | null> | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    source.current = (p.get("src") || p.get("utm_source") || p.get("ref") || "").slice(0, 120);
    fetch("/api/config")
      .then((r) => r.json())
      .then((c) => c.bookingUrl && setBookingUrl(c.bookingUrl))
      .catch(() => undefined);
  }, []);

  const questions = audience ? QUIZ[audience] : [];
  const q = questions[step];

  const createLead = (a: Audience) => {
    leadPromise.current = fetch("/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ audience: a, source: source.current }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const id = (j?.id as string) ?? null;
        setLeadId(id);
        return id;
      })
      .catch(() => null);
    return leadPromise.current;
  };

  // Every answer is saved as it happens, so drop-offs are still data.
  const saveAnswer = async (id: string, value: string | string[]) => {
    const lid = leadId ?? (await leadPromise.current);
    if (!lid) return;
    fetch(`/api/leads/${lid}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answers: { [id]: value } }),
      keepalive: true,
    }).catch(() => undefined);
  };

  const pickAudience = (a: Audience) => {
    if (a !== audience) {
      setAnswers({});
      setStep(0);
      void createLead(a);
    }
    setAudience(a);
    setTimeout(() => setPhase("q"), 160);
  };

  const advance = () => {
    if (step + 1 < questions.length) setStep(step + 1);
    else setPhase("teaser");
  };

  const choose = (opt: string) => {
    if (!q) return;
    if (q.kind === "single") {
      setAnswers((a) => ({ ...a, [q.id]: opt }));
      void saveAnswer(q.id, opt);
      setTimeout(advance, 180);
    } else {
      setAnswers((a) => {
        const cur = Array.isArray(a[q.id]) ? (a[q.id] as string[]) : [];
        return { ...a, [q.id]: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt] };
      });
    }
  };

  const nextMulti = () => {
    if (!q) return;
    const v = answers[q.id];
    if (Array.isArray(v) && v.length) void saveAnswer(q.id, v);
    advance();
  };

  const back = () => {
    if (phase === "q" && step > 0) setStep(step - 1);
    else if (phase === "q") setPhase("audience");
    else if (phase === "teaser") setPhase("q");
    else if (phase === "audience") setPhase("hook");
  };

  const preview = useMemo(() => (audience && phase === "teaser" ? rulesRoadmap(audience, answers) : null), [audience, answers, phase]);

  const phoneOk = cleanPhone(contact.phone).length >= 11;
  const emailOk = isEmail(contact.email);
  const detailsOk = !!cleanName(contact.name) && (phoneOk || emailOk);
  const contactOk = detailsOk && agreed;

  const submitContact = async () => {
    if (!audience || !contactOk) return;
    setSending(true);
    setError(null);
    try {
      const lid = leadId ?? (await leadPromise.current) ?? (await createLead(audience));
      if (!lid) throw new Error("no lead");
      const res = await fetch(`/api/leads/${lid}/roadmap`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contact, answers, consent: agreed }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Something broke. Try again.");
      setRoadmap(j.roadmap);
      setPhase("roadmap");
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e instanceof Error && e.message !== "no lead" ? e.message : "Couldn't reach us. Check your signal and try again.");
    } finally {
      setSending(false);
    }
  };

  const progress = phase === "audience" ? 1 / TOTAL_STEPS : phase === "q" ? (step + 2) / TOTAL_STEPS : 1;

  return (
    <main className="screen">
      {phase === "hook" && (
        <div className="flex flex-1 flex-col">
          <header className="flex justify-center pt-4">
            <Wordmark className="h-10" />
          </header>
          <div className="mt-auto">
            <Eyebrow className="rise eyebrow-pulse">Free · 20 taps · 2 minutes</Eyebrow>
            <h1 className="heading rise rise-2 mt-4 text-[clamp(36px,12vw,60px)]">
              Find the leak.
              <br />
              <span className="text-petal">Fix it first.</span>
            </h1>
            <p className="italic-sub rise rise-3 mt-4 text-[20px] text-white/80">
              Answer 20 quick questions. Get a roadmap built on your numbers, not a template.
            </p>
            <div className="rise rise-3 mt-10">
              <Btn spear onClick={() => setPhase("audience")} data-testid="quiz-start">
                Start
              </Btn>
            </div>
            {/* Said up front, so the contact step at the end is no surprise. */}
            <p className="mt-4 text-center text-[14px] text-white/65">Answers save as you go. At the end we ask where to send your roadmap.</p>
            <LegalLinks className="mt-4" />
          </div>
          {/* Entry screen only: never over a question or the pinned button mid-flow. */}
          <StorageNotice />
        </div>
      )}

      {(phase === "audience" || phase === "q" || phase === "teaser") && (
        <>
          <TopBar onBack={back} right={<span className="micro text-white/50">{phase === "teaser" ? "Done" : `${phase === "audience" ? 1 : step + 2} / ${TOTAL_STEPS}`}</span>} />
          <Progress value={progress} />
        </>
      )}

      {phase === "audience" && (
        <div className="rise mt-8 flex flex-1 flex-col">
          <Eyebrow>First</Eyebrow>
          <h1 className="heading mt-3 text-[clamp(29px,9.6vw,48px)]">Which one are you?</h1>
          <div className="mt-8 flex flex-col gap-3">
            {AUDIENCES.map((a) => (
              <button key={a.id} type="button" className="chip py-5" data-on={audience === a.id} onClick={() => pickAudience(a.id)} data-testid={`aud-${a.id}`}>
                <span className="heading block text-[clamp(17px,5.6vw,28px)]">{a.label}</span>
                <span className="italic-sub mt-1 block text-[16px] font-normal text-white/60">{a.line}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === "q" && q && (
        <div key={q.id} className="rise mt-8 flex flex-1 flex-col">
          <h1 className="heading text-[clamp(25px,8.4vw,42px)]" data-testid="quiz-q">
            {q.q}
          </h1>
          {q.sub && <p className="italic-sub mt-2 text-[17px] text-white/60">{q.sub}</p>}
          <div className={`mt-7 grid gap-2 ${q.options.length > 5 && q.options.every((o) => o.length < 16) ? "grid-cols-2" : "grid-cols-1"}`}>
            {q.options.map((o) => {
              const v = answers[q.id];
              const on = Array.isArray(v) ? v.includes(o) : v === o;
              return (
                <button key={o} type="button" className="chip" data-on={on} onClick={() => choose(o)}>
                  {o}
                </button>
              );
            })}
          </div>
          {q.kind === "multi" && (
            <div className="mt-auto pt-6">
              <Btn onClick={nextMulti} disabled={!(Array.isArray(answers[q.id]) && (answers[q.id] as string[]).length)} data-testid="quiz-next">
                Next
              </Btn>
            </div>
          )}
        </div>
      )}

      {phase === "teaser" && preview && (
        <div className="rise mt-8 flex flex-1 flex-col">
          <Eyebrow>Your read</Eyebrow>
          <p className="heading mt-3 text-[22px] text-white/70">{preview.stage}</p>
          <p className="impact mt-2 text-[clamp(38px,12.8vw,64px)] leading-none text-petal">{preview.stat.value}</p>
          <p className="italic-sub mt-2 text-[18px] text-white/75">{preview.stat.label}</p>
          <Hairline className="my-7" />
          <h2 className="heading text-[clamp(19px,6.4vw,32px)]">Your 3-step roadmap is ready.</h2>
          <p className="mt-2 text-[17px] text-white/65">Where should it go? The full plan opens right after.</p>

          <form
            className="mt-6 flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              void submitContact();
            }}
          >
            <input className="field" placeholder="Your Name" autoComplete="name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} aria-label="Name" />
            <input className="field" placeholder="Phone" type="tel" inputMode="tel" autoComplete="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} aria-label="Phone" />
            <input className="field" placeholder="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} aria-label="Email" />
            <input className="field" placeholder="Instagram (optional)" autoCapitalize="none" autoCorrect="off" value={contact.instagram} onChange={(e) => setContact({ ...contact, instagram: e.target.value })} aria-label="Instagram" />
            <p className="micro text-white/45">Name plus a phone or email.</p>
            <label className="consent">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} data-testid="quiz-consent" />
              <span>
                {CONSENT.lead} See our <Link href="/privacy">privacy policy</Link> and <Link href="/terms">terms</Link>.
              </span>
            </label>
            {error && <p className="text-[16px] text-proof-red">{error}</p>}
            <button type="submit" className="btn btn-primary mt-2" disabled={!contactOk || sending} data-testid="quiz-submit">
              <span>{sending ? "Building it…" : detailsOk && !agreed ? "Tick the box above" : "Show my roadmap"}</span>
              {!sending && <Spear className="h-[0.6em] w-auto" />}
            </button>
          </form>
        </div>
      )}

      {phase === "roadmap" && roadmap && <RoadmapView r={roadmap} name={cleanName(contact.name)} bookingUrl={bookingUrl} />}
    </main>
  );
}

function RoadmapView({ r, name, bookingUrl }: { r: Roadmap; name: string; bookingUrl: string }) {
  return (
    <div className="flex flex-1 flex-col pb-6" data-testid="roadmap">
      <header className="flex items-center justify-between pt-2">
        <Wordmark className="h-8" />
        <span className="micro text-white/45">{new Date().toLocaleDateString("en-US", { month: "numeric", day: "numeric", year: "2-digit" })}</span>
      </header>

      <Eyebrow className="rise mt-10">{name ? `${name.split(" ")[0]}'s roadmap` : "Your roadmap"}</Eyebrow>
      <p className="heading rise mt-3 text-[22px] text-white/70">{r.stage}</p>
      <p className="impact rise rise-2 mt-1 text-[clamp(52px,17vw,84px)] leading-none text-petal">{r.stat.value}</p>
      <p className="italic-sub rise rise-2 mt-2 text-[18px] text-white/75">{r.stat.label}</p>

      <h1 className="heading rise rise-3 mt-8 text-[clamp(26px,8.8vw,44px)]">{r.headline}</h1>
      <p className="rise rise-3 mt-3 text-[19px] leading-relaxed text-white/85">{r.diagnosis}</p>

      <div className="mt-8 flex flex-col">
        {r.steps.map((s, i) => (
          <div key={i} className="border-t border-petal/25 py-5">
            <p className="eyebrow">{s.when}</p>
            <p className="heading mt-2 text-[clamp(17px,5.6vw,28px)]">{s.title}</p>
            <p className="mt-1 text-[17px] text-white/75">{s.detail}</p>
          </div>
        ))}
      </div>

      <Bracketed className="mt-4 bg-black/25 p-6">
        <p className="text-[18px] text-white/85">{r.cta.message}</p>
        <a href={bookingUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-5" data-testid="cta">
          <span>{r.cta.label}</span>
          <Spear className="h-[0.6em] w-auto" />
        </a>
      </Bracketed>

      <p className="micro mt-6 text-center text-white/40">Screenshot this. It&rsquo;s yours.</p>
      <LegalLinks className="mt-3" />
    </div>
  );
}
