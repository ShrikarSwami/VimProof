"use client";
// VimProof: info -> question -> record -> captions -> review -> render -> share.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bracketed, Btn, Eyebrow, Hairline, Progress, TopBar, Wordmark } from "@/components/ui";
import { formatMoney, newId, parseAmountToCents, payPeriod, TIMEFRAMES, timeframeLine, cleanName } from "@/lib/format";
import { pickQuestion, STORY_MAX_SEC, SUBLINE, type ProofQuestion } from "@/lib/questions";
import { estimateWords, retime } from "@/lib/captions";
import type { RefScore, TranscriptSource } from "@/lib/types";
import { canRecord, download, extFor, probeDuration, shareOrDownload } from "@/lib/client/media";
import { transcribeVideo } from "@/lib/client/audio";
import { speechAvailable } from "@/lib/client/speech";
import { ACCENTS, ACCENT_TEXT, proofCardPng, type Accent, type CardData } from "@/lib/client/proofcard";
import { primeAudio, renderStory, type RenderResult } from "@/lib/client/render";
import Recorder, { type RecordedTake } from "./Recorder";
import { editOrder, type ClientConfig, type ClientTake } from "./types";

type Phase = "info" | "question" | "record" | "blocked" | "captions" | "review" | "render" | "done";

const LS = { done: "vp_done", skip: "vp_skip", name: "vp_name", tf: "vp_tf", count: "vp_count" };
const ACCENT_ORDER: Accent[] = ["red", "blue", "green", "white"];

function readList(k: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(k) || "[]");
  } catch {
    return [];
  }
}
function pushList(k: string, v: string) {
  const list = readList(k);
  if (!list.includes(v)) localStorage.setItem(k, JSON.stringify([...list, v]));
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "proof";

export default function ProofFlow() {
  const [cfg, setCfg] = useState<ClientConfig>({ whisper: false, llm: false, store: "file", bookingUrl: "" });
  const [phase, setPhase] = useState<Phase>("info");
  const [name, setName] = useState("");
  const [amountText, setAmountText] = useState("");
  const [tf, setTf] = useState("week");
  const [question, setQuestion] = useState<ProofQuestion>(() => pickQuestion([]));
  const [blocked, setBlocked] = useState<"denied" | "unsupported" | "error">("denied");
  const [takes, setTakes] = useState<ClientTake[]>([]);
  const [ref, setRef] = useState<RefScore | null>(null);
  const [refState, setRefState] = useState<"off" | "pending" | "done" | "failed">("off");
  const [accent, setAccent] = useState<Accent>("red");
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [saved, setSaved] = useState<"no" | "saving" | "yes" | "failed">("no");
  const [toast, setToast] = useState<string | null>(null);

  const subId = useRef<string | null>(null); // made on first save, never during prerender
  const takesRef = useRef<ClientTake[]>([]);
  const pending = useRef<Map<string, Promise<void>>>(new Map());
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    takesRef.current = takes;
  }, [takes]);

  // Config + remembered name. Client-only values, so read them after mount.
  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then(setCfg)
      .catch(() => undefined);
    const n = localStorage.getItem(LS.name);
    const t = localStorage.getItem(LS.tf);
    const count = Number(localStorage.getItem(LS.count) || 0);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from localStorage */
    if (n) setName(n);
    if (t) setTf(t);
    setAccent(ACCENT_ORDER[count % ACCENT_ORDER.length]);
    setQuestion(pickQuestion(readList(LS.done), readList(LS.skip)));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const amountCents = parseAmountToCents(amountText);
  // Built only once the card is on screen: payPeriod reads today's date, which can't run at prerender.
  const needsCard = phase === "review" || phase === "render" || phase === "done";
  const card: CardData | null = useMemo(
    () =>
      needsCard
        ? { name: cleanName(name) || "Your Name", amount: amountCents ? formatMoney(amountCents) : "$0", period: payPeriod(tf), workLine: timeframeLine(tf) }
        : null,
    [needsCard, name, amountCents, tf],
  );

  // ---- takes + transcription ----

  const patchTake = (id: string, patch: Partial<ClientTake>) => setTakes((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  const transcribe = useCallback(
    (id: string, blob: Blob, durationSec: number, liveText: string) => {
      const job = (async () => {
        let out: { transcript: string; words: ClientTake["words"]; source: TranscriptSource } = { transcript: "", words: [], source: "manual" };
        if (cfg.whisper) {
          try {
            const r = await transcribeVideo(blob);
            out = { transcript: r.text, words: r.words.length ? r.words : estimateWords(r.text, durationSec), source: "whisper" };
          } catch {
            /* fall through */
          }
        }
        if (out.source === "manual" && liveText) out = { transcript: liveText, words: estimateWords(liveText, durationSec), source: "browser" };
        patchTake(id, { ...out, status: "done" });
      })();
      pending.current.set(id, job);
      return job;
    },
    [cfg.whisper],
  );

  const onTake = useCallback(
    (t: RecordedTake) => {
      const take: ClientTake = {
        id: t.id,
        role: t.role,
        index: t.index,
        prompt: t.prompt,
        blob: t.blob,
        mime: t.mime,
        durationSec: t.durationSec,
        transcript: "",
        words: [],
        source: "none",
        status: "pending",
        inStory: false,
      };
      setTakes((ts) => [...ts, take]);
      void transcribe(t.id, t.blob, t.durationSec, t.liveText);
    },
    [transcribe],
  );

  const onRemove = useCallback((ids: string[]) => {
    setTakes((ts) => ts.filter((t) => !ids.includes(t.id)));
    ids.forEach((id) => pending.current.delete(id));
  }, []);

  const waitForTranscripts = async (ms: number) => {
    await Promise.race([Promise.all([...pending.current.values()]), new Promise((r) => setTimeout(r, ms))]);
  };

  const refInput = (ts: ClientTake[]) => ({
    question: question.text,
    cues: question.clips.map((c) => c.cue),
    clips: ts.map((t) => ({ label: t.role === "hook" ? "hook" : `${t.role} ${t.index + 1}`, transcript: t.transcript, seconds: t.durationSec })),
    totalSec: ts.reduce((a, t) => a + t.durationSec, 0),
  });

  const getFollowups = useCallback(async () => {
    if (!cfg.llm) return null;
    await waitForTranscripts(25_000);
    const clips = takesRef.current.filter((t) => t.role === "clip");
    if (!clips.some((t) => t.transcript.trim())) return null;
    const res = await fetch("/api/ref", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "followup", input: refInput(clips) }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { swap: boolean; followups: string[] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.llm, question]);

  const onDenied = useCallback((reason: "denied" | "unsupported" | "error") => {
    setBlocked(reason);
    setPhase("blocked");
  }, []);

  const resetTakes = () => {
    setTakes([]);
    pending.current.clear();
    setRef(null);
    setRefState("off");
    setResult(null);
    setRenderError(null);
    setSaved("no");
    subId.current = null;
  };

  const swap = () => {
    pushList(LS.skip, question.id);
    setQuestion(pickQuestion(readList(LS.done), readList(LS.skip)));
    resetTakes();
    setPhase("question");
  };

  const toCaptions = useCallback(() => setPhase("captions"), []);

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    resetTakes();
    const durationSec = (await probeDuration(file)) || 30;
    const id = newId("take");
    setTakes([
      { id, role: "upload", index: 0, prompt: question.text, blob: file, mime: file.type || "video/mp4", durationSec, transcript: "", words: [], source: "none", status: "pending", inStory: true },
    ]);
    void transcribe(id, file, durationSec, "");
    setPhase("captions");
  };

  // ---- review ----

  const storyTakes = editOrder(takes).filter((t) => t.inStory);
  const storySec = storyTakes.reduce((a, t) => a + t.durationSec, 0);

  const enterReview = () => {
    // Default story: hook, then clips in order while it fits in one Instagram story.
    let total = 0;
    const picked = new Set<string>();
    editOrder(takes).forEach((t, i) => {
      if (i === 0 || total + t.durationSec <= STORY_MAX_SEC) {
        picked.add(t.id);
        total += t.durationSec;
      }
    });
    setTakes((ts) => ts.map((t) => ({ ...t, inStory: picked.has(t.id) })));
    setPhase("review");

    const scoreable = takes.filter((t) => t.transcript.trim());
    if (cfg.llm && scoreable.length && refState === "off") {
      setRefState("pending");
      fetch("/api/ref", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "score", input: refInput(editOrder(takes)) }) })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((s: RefScore) => {
          setRef(s);
          setRefState("done");
        })
        .catch(() => setRefState("failed"));
    }
  };

  // Proof card preview, regenerated when the card changes.
  useEffect(() => {
    if (!card) return;
    let url: string | null = null;
    let live = true;
    proofCardPng(card, accent)
      .then((b) => {
        if (!live) return;
        url = URL.createObjectURL(b);
        setCardUrl(url);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [card, accent]);

  const save = async (video: RenderResult | null) => {
    setSaved("saving");
    subId.current ??= newId("sub");
    const ts = editOrder(takesRef.current);
    const sources = new Set(ts.map((t) => t.source));
    const source: TranscriptSource = sources.has("whisper") ? "whisper" : sources.has("browser") ? "browser" : ts.some((t) => t.transcript) ? "manual" : "none";
    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: subId.current,
          name: cleanName(name),
          amountCents,
          timeframe: tf,
          questionId: question.id,
          storySec: video ? video.durationSec : 0,
          transcriptSource: source,
          ref,
          video: video ? { mimeType: video.mime, bytes: video.blob.size, width: video.width, height: video.height } : null,
          segments: ts.map((t) => ({
            role: t.role,
            index: t.index + 1,
            prompt: t.prompt,
            durationSec: t.durationSec,
            transcript: t.transcript,
            words: t.words,
            source: t.source,
            inStory: t.inStory,
          })),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setSaved("yes");
      pushList(LS.done, question.id);
      localStorage.setItem(LS.count, String(Number(localStorage.getItem(LS.count) || 0) + 1));
    } catch {
      setSaved("failed");
    }
  };

  const makeVideo = async () => {
    if (!card) return;
    const audio = primeAudio(); // inside the tap, so iOS lets sound through
    setPhase("render");
    setProgress(0);
    setRenderError(null);
    try {
      const out = await renderStory({
        takes: storyTakes.map((t) => ({ blob: t.blob, words: t.words, durationSec: t.durationSec })),
        card,
        accent,
        audio,
        onProgress: setProgress,
      });
      if (!out.blob.size) throw new Error("empty render");
      setResult(out);
      setPhase("done");
      void save(out);
    } catch (e) {
      setRenderError(e instanceof Error ? e.message : "render failed");
      setPhase("done");
      void save(null);
    } finally {
      void audio.close().catch(() => undefined);
    }
  };

  const cardOnly = () => {
    setPhase("done");
    void save(null);
  };

  const resultUrl = useMemo(() => (result ? URL.createObjectURL(result.blob) : null), [result]);
  useEffect(() => () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
  }, [resultUrl]);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2200);
  };

  const shareVideo = async () => {
    if (!result) return;
    const r = await shareOrDownload(result.blob, `vimproof-${slug(name)}.${extFor(result.mime)}`, "Proof of work");
    if (r === "downloaded") flash("Saved. Post it to your story.");
  };
  const shareCard = async () => {
    if (!card) return;
    const b = await proofCardPng(card, accent);
    const r = await shareOrDownload(b, `proof-${slug(name)}.png`, "Proof of work");
    if (r === "downloaded") flash("Proof card saved.");
  };

  const startOver = () => {
    resetTakes();
    setQuestion(pickQuestion(readList(LS.done), readList(LS.skip)));
    setPhase("question");
  };

  // ---- screens ----

  if (phase === "record") {
    return (
      <Recorder
        question={question}
        useBrowserSpeech={!cfg.whisper}
        onTake={onTake}
        onRemove={onRemove}
        getFollowups={getFollowups}
        onSwap={swap}
        onDenied={onDenied}
        onDone={toCaptions}
      />
    );
  }

  return (
    <main className="screen">
      {phase === "info" && (
        <>
          <TopBar right={<Wordmark className="h-7" />} onBack={() => history.back()} />
          <div className="rise mt-6">
            <Eyebrow>Proof of work</Eyebrow>
            <h1 className="heading mt-3 text-[52px]">What hit the account?</h1>
          </div>
          <form
            className="mt-8 flex flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (!cleanName(name) || !amountCents) return;
              localStorage.setItem(LS.name, cleanName(name));
              localStorage.setItem(LS.tf, tf);
              setPhase("question");
            }}
          >
            <label className="eyebrow text-white/60" htmlFor="name">
              Name on the card
            </label>
            <input id="name" className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last" autoComplete="name" autoCapitalize="words" enterKeyHint="next" />

            <label className="eyebrow mt-8 text-white/60" htmlFor="amount">
              Amount
            </label>
            <div className="mt-1 flex items-baseline border-b border-petal/40 focus-within:border-petal">
              <span className="impact text-[56px] text-petal">$</span>
              <input
                id="amount"
                className="impact w-full bg-transparent py-1 text-[72px] text-petal outline-none placeholder:text-petal/25"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value.replace(/[^\d.,kKmM]/g, ""))}
                onBlur={() => amountCents && setAmountText((amountCents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 }))}
                inputMode="decimal"
                placeholder="0"
                aria-label="Amount in dollars"
                enterKeyHint="done"
              />
            </div>
            <p className="italic-sub mt-2 text-[15px] text-white/50">What actually hit your account. Not projected. Not revenue.</p>

            <p className="eyebrow mt-8 text-white/60">Over</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {TIMEFRAMES.map((t) => (
                <button key={t.id} type="button" className="chip text-center" data-on={tf === t.id} onClick={() => setTf(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>

            <div className="mt-auto pt-8">
              <button type="submit" className="btn btn-primary" disabled={!cleanName(name) || !amountCents}>
                Next
              </button>
            </div>
          </form>
        </>
      )}

      {phase === "question" && (
        <>
          <TopBar onBack={() => setPhase("info")} right={<Wordmark className="h-7" />} />
          <div className="rise mt-6 flex flex-1 flex-col">
            <Eyebrow>Your question</Eyebrow>
            <h1 className="heading mt-4 text-[46px]" data-testid="question">
              {question.text}
            </h1>
            <p className="italic-sub mt-3 text-[20px] text-petal">{SUBLINE}</p>
            <Hairline className="my-8" />
            <ol className="flex flex-col gap-3">
              {question.clips.map((c, i) => (
                <li key={i} className="flex gap-4">
                  <span className="impact w-7 text-[18px] text-petal/70">0{i + 1}</span>
                  <span className="text-[17px] text-white/75">{c.cue}</span>
                </li>
              ))}
            </ol>
            <p className="micro mt-6 text-white/45">4 short clips · ~30s each · you can wrap after the first</p>

            <div className="mt-auto flex flex-col gap-3 pt-8">
              <Btn spear onClick={() => (canRecord() ? setPhase("record") : onDenied("unsupported"))} data-testid="ready">
                I&rsquo;m ready
              </Btn>
              <Btn variant="ghost" onClick={swap}>
                Swap it
              </Btn>
              <Btn variant="quiet" onClick={() => fileInput.current?.click()}>
                Upload a video instead
              </Btn>
            </div>
          </div>
        </>
      )}

      {phase === "blocked" && (
        <>
          <TopBar onBack={() => setPhase("question")} />
          <div className="mt-10 flex flex-1 flex-col">
            <Eyebrow>{blocked === "denied" ? "Camera blocked" : "Camera unavailable"}</Eyebrow>
            <h1 className="heading mt-4 text-[44px]">{blocked === "denied" ? "Let it see you." : "This browser can't record."}</h1>
            {blocked === "denied" ? (
              <div className="mt-4 flex flex-col gap-3 text-[18px] text-white/75">
                <p>
                  <b className="text-white">iPhone:</b> Settings → Apps → Safari → Camera and Microphone → Allow. Then come back and tap Try again.
                </p>
                <p>
                  <b className="text-white">Android:</b> tap the lock icon next to the address, turn on Camera and Microphone.
                </p>
              </div>
            ) : (
              <p className="mt-4 text-[18px] text-white/75">Open this link in Safari or Chrome. Or record with your camera app and upload it here.</p>
            )}
            <div className="mt-auto flex flex-col gap-3 pt-8">
              {blocked !== "unsupported" && <Btn onClick={() => setPhase("record")}>Try again</Btn>}
              <Btn variant={blocked === "unsupported" ? "primary" : "ghost"} onClick={() => fileInput.current?.click()}>
                Upload a video
              </Btn>
            </div>
          </div>
        </>
      )}

      {phase === "captions" && (
        <Captions
          takes={editOrder(takes)}
          whisper={cfg.whisper}
          speech={speechAvailable()}
          onEdit={(id, text) => {
            const t = takes.find((x) => x.id === id);
            if (!t) return;
            patchTake(id, { transcript: text, words: retime(t.words, text, t.durationSec), source: t.source === "none" || (t.source === "manual" && !t.transcript) ? "manual" : t.source });
          }}
          onBack={startOver}
          onNext={enterReview}
        />
      )}

      {phase === "review" && (
        <>
          <TopBar onBack={() => setPhase("captions")} right={<Wordmark className="h-7" />} />
          <Eyebrow className="mt-4">Your proof</Eyebrow>
          <div className="mt-4 flex gap-4">
            <div className="w-[46%] shrink-0">
              <div className="aspect-[9/16] w-full bg-card-black">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cardUrl && <img src={cardUrl} alt="Proof card preview" className="h-full w-full object-cover" />}
              </div>
            </div>
            <div className="flex flex-1 flex-col">
              <p className="impact text-[34px]" style={{ color: ACCENT_TEXT[accent] }}>
                {card?.amount}
              </p>
              <p className="italic-sub text-[17px] text-white/80">{card?.name}</p>
              <p className="micro mt-1 text-white/50">{card?.period}</p>
              <p className="eyebrow mt-5 text-white/60">Card color</p>
              <div className="mt-2 flex gap-2">
                {ACCENT_ORDER.map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-label={a}
                    onClick={() => setAccent(a)}
                    className={`h-10 w-10 border-2 ${accent === a ? "border-petal" : "border-transparent"}`}
                    style={{ background: ACCENTS[a] }}
                  />
                ))}
              </div>
            </div>
          </div>

          {refState !== "off" && (
            <Bracketed className="mt-6 bg-black/25 p-5">
              <Eyebrow>The ref</Eyebrow>
              {refState === "pending" && <p className="italic-sub mt-2 text-white/60">Watching your tape…</p>}
              {refState === "failed" && <p className="italic-sub mt-2 text-white/60">The ref sat this one out.</p>}
              {ref && (
                <>
                  <p className="mt-2 text-[18px]">{ref.roast}</p>
                  <p className="mt-3 text-[17px] text-petal">
                    <b>Fix:</b> {ref.fix}
                  </p>
                  {ref.trim_before_posting.length > 0 && <p className="micro mt-3 text-white/55">Trim before posting: {ref.trim_before_posting.join(" · ")}</p>}
                  <button type="button" onClick={startOver} className="micro mt-4 text-petal underline underline-offset-4">
                    Retake the whole thing
                  </button>
                </>
              )}
            </Bracketed>
          )}

          {takes.length > 0 && (
            <div className="mt-6">
              <div className="flex items-baseline justify-between">
                <Eyebrow>In the story</Eyebrow>
                <span className={`micro ${storySec > STORY_MAX_SEC ? "text-proof-red" : "text-white/55"}`}>
                  {Math.round(storySec)}s / {STORY_MAX_SEC}s
                </span>
              </div>
              <div className="mt-3 flex flex-col gap-2">
                {editOrder(takes).map((t) => (
                  <button key={t.id} type="button" className="chip flex items-center gap-3" data-on={t.inStory} onClick={() => patchTake(t.id, { inStory: !t.inStory })}>
                    <span className={`h-4 w-4 shrink-0 border ${t.inStory ? "border-petal bg-petal" : "border-white/40"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="micro block text-white/50">
                        {t.role === "hook" ? "Hook · plays first" : t.role === "upload" ? "Your video" : `${t.role === "clip" ? "Clip" : "Follow-up"} ${t.index + 1}`} · {Math.round(t.durationSec)}s
                      </span>
                      <span className="block truncate text-[16px] font-normal text-white/80">{t.transcript || t.prompt}</span>
                    </span>
                  </button>
                ))}
              </div>
              {storySec > STORY_MAX_SEC && <p className="italic-sub mt-2 text-[15px] text-white/60">Instagram cuts stories at 60s. Turn a clip off.</p>}
            </div>
          )}

          <div className="mt-auto flex flex-col gap-3 pt-8">
            <Btn spear onClick={() => void makeVideo()} disabled={!storyTakes.length} data-testid="make">
              Make the video
            </Btn>
            <Btn variant="quiet" onClick={cardOnly}>
              Just the proof card
            </Btn>
          </div>
        </>
      )}

      {phase === "render" && (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <Eyebrow className="eyebrow-pulse">Cutting your story</Eyebrow>
          <p className="impact mt-4 text-[64px] text-petal">{Math.round(progress * 100)}%</p>
          <Progress value={progress} className="mt-4" />
          <p className="italic-sub mt-4 text-white/60">It plays through once in real time. Keep this screen open.</p>
        </div>
      )}

      {phase === "done" && (
        <>
          <TopBar right={<Wordmark className="h-7" />} />
          <Eyebrow className="mt-4">{renderError ? "Proof card ready" : result ? "Ready to post" : "Proof card ready"}</Eyebrow>
          <h1 className="heading mt-3 text-[48px]">Earn your seat.</h1>
          <div className="mx-auto mt-5 aspect-[9/16] w-[72%] bg-card-black">
            {resultUrl ? (
              <video src={resultUrl ?? undefined} className="h-full w-full object-cover" controls playsInline data-testid="final-video" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              cardUrl && <img src={cardUrl} alt="Proof card" className="h-full w-full object-cover" />
            )}
          </div>
          {renderError && (
            <p className="italic-sub mt-4 text-[16px] text-white/65">
              This phone couldn&rsquo;t burn the captions in. Your proof card and raw clip are below, and your answer is saved.
            </p>
          )}
          <div className="mt-6 flex flex-col gap-3">
            {result && (
              <Btn spear onClick={() => void shareVideo()}>
                Share to story
              </Btn>
            )}
            <Btn variant={result ? "ghost" : "primary"} onClick={() => void shareCard()}>
              Save proof card
            </Btn>
            {renderError && storyTakes[0] && (
              <Btn variant="ghost" onClick={() => download(storyTakes[0].blob, `vimproof-raw.${extFor(storyTakes[0].mime)}`)}>
                Save raw clip
              </Btn>
            )}
            <Btn variant="quiet" onClick={startOver}>
              Record another
            </Btn>
          </div>
          <p className="micro mt-4 text-center text-white/40" data-testid="saved">
            {saved === "saving" ? "Saving…" : saved === "yes" ? "Saved to the playbook" : saved === "failed" ? "Couldn't save. Check your signal." : ""}
          </p>
          {saved === "failed" && (
            <Btn variant="quiet" onClick={() => void save(result)}>
              Try saving again
            </Btn>
          )}
          <Link href="/" className="micro mt-2 block text-center text-white/40">
            Home
          </Link>
        </>
      )}

      <input ref={fileInput} type="file" accept="video/*" className="hidden" onChange={(e) => void onUpload(e.target.files?.[0])} data-testid="upload" />
      {toast && <div className="micro fixed inset-x-0 bottom-8 mx-auto w-fit bg-petal px-4 py-3 text-prussian">{toast}</div>}
    </main>
  );
}

function Captions(props: {
  takes: ClientTake[];
  whisper: boolean;
  speech: boolean;
  onEdit: (id: string, text: string) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const { takes } = props;
  const busy = takes.some((t) => t.status === "pending");
  const anyText = takes.some((t) => t.transcript.trim());
  const how = props.whisper ? "Auto-transcribed." : props.speech ? "Caught live by your browser. Fix anything it missed." : "Type what you said. Or skip, captions are optional.";
  return (
    <>
      <TopBar onBack={props.onBack} right={<Wordmark className="h-7" />} />
      <Eyebrow className="mt-4">Captions</Eyebrow>
      <h1 className="heading mt-3 text-[44px]">{busy ? "Writing it down…" : "Check your words."}</h1>
      <p className="italic-sub mt-2 text-white/60">{busy ? "Give it a few seconds." : how}</p>
      {busy && <Progress value={takes.filter((t) => t.status === "done").length / Math.max(1, takes.length)} className="mt-4" />}
      <div className="mt-6 flex flex-col gap-5">
        {takes.map((t) => (
          <div key={t.id}>
            <p className="micro text-white/50">
              {t.role === "hook" ? "Hook" : t.role === "upload" ? "Your video" : `${t.role === "clip" ? "Clip" : "Follow-up"} ${t.index + 1}`} · {Math.round(t.durationSec)}s · {t.prompt}
            </p>
            <textarea
              className="mt-2 min-h-[96px] w-full resize-y border border-petal/25 bg-black/25 p-3 text-[17px] leading-snug text-white outline-none focus:border-petal"
              value={t.transcript}
              disabled={t.status === "pending"}
              placeholder={t.status === "pending" ? "Transcribing…" : "What you said…"}
              onChange={(e) => props.onEdit(t.id, e.target.value)}
              aria-label={`Caption for ${t.role} ${t.index + 1}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-auto flex flex-col gap-3 pt-8">
        <Btn onClick={props.onNext} disabled={busy} data-testid="captions-next">
          {anyText ? "Looks right" : "Skip captions"}
        </Btn>
      </div>
    </>
  );
}
