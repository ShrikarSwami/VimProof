"use client";
// VimProof: stats (demo) -> your 6 clips -> record -> captions -> review -> full cut -> shorts.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Btn, Eyebrow, Hairline, Progress, TopBar, Wordmark } from "@/components/ui";
import { formatMoney, newId, parseAmountToCents, payPeriod, TIMEFRAMES, timeframeLine, cleanName } from "@/lib/format";
import { INTRO, pickSet, STORY_MAX_SEC, swapQuestion, type ProofQuestion } from "@/lib/questions";
import { estimateWords, retime } from "@/lib/captions";
import type { TranscriptSource } from "@/lib/types";
import { canRecord, deviceType, download, extFor, probeDuration, shareOrDownload, type DeviceType } from "@/lib/client/media";
import { renderSVG } from "uqr";
import { transcribeVideo } from "@/lib/client/audio";
import { speechAvailable } from "@/lib/client/speech";
import { ACCENTS, ACCENT_TEXT, proofCardPng, type Accent, type CardData } from "@/lib/client/proofcard";
import { fullCut, primeAudio, renderTimeline, shortCut, timelineSec, type CutAnswer, type RenderResult, type RenderTake } from "@/lib/client/render";
import Recorder, { type RecordedTake } from "./Recorder";
import { clipLabel, type ClientConfig, type ClientTake } from "./types";

type Phase = "info" | "plan" | "record" | "blocked" | "captions" | "review" | "render" | "done";

const LS = { done: "vp_done", name: "vp_name", tf: "vp_tf", count: "vp_count" };
const ACCENT_ORDER: Accent[] = ["red", "blue", "green", "white"];

function readList(k: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(k) || "[]");
  } catch {
    return [];
  }
}
function pushList(k: string, vs: string[]) {
  const list = readList(k);
  localStorage.setItem(k, JSON.stringify([...list, ...vs.filter((v) => !list.includes(v))]));
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "proof";
const asRender = (t: ClientTake): RenderTake => ({ blob: t.blob, words: t.words, durationSec: t.durationSec });

type ShortState = { status: "idle" | "rendering" | "ready" | "failed"; progress: number; result?: RenderResult };

export default function ProofFlow() {
  const [cfg, setCfg] = useState<ClientConfig>({ whisper: false, store: "file", bookingUrl: "" });
  const [phase, setPhase] = useState<Phase>("info");
  const [name, setName] = useState("");
  const [amountText, setAmountText] = useState("");
  const [tf, setTf] = useState("week");
  const [set, setSet] = useState<ProofQuestion[]>([]);
  const [blocked, setBlocked] = useState<"denied" | "unsupported" | "error">("denied");
  const [takes, setTakes] = useState<ClientTake[]>([]);
  const [accent, setAccent] = useState<Accent>("red");
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [shorts, setShorts] = useState<Record<number, ShortState>>({});
  const [saved, setSaved] = useState<"no" | "saving" | "yes" | "failed">("no");
  const [toast, setToast] = useState<string | null>(null);
  const [device, setDevice] = useState<DeviceType>("phone"); // real value set on mount, never at prerender
  const [laptopChoice, setLaptopChoice] = useState<"ask" | "here" | "phone">("ask");

  const subId = useRef<string | null>(null); // made on first save, never during prerender
  const takesRef = useRef<ClientTake[]>([]);
  const pending = useRef<Map<string, Promise<void>>>(new Map());
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = useRef(false); // one render at a time

  useEffect(() => {
    takesRef.current = takes;
  }, [takes]);

  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then(setCfg)
      .catch(() => undefined);
    const n = localStorage.getItem(LS.name);
    const t = localStorage.getItem(LS.tf);
    const count = Number(localStorage.getItem(LS.count) || 0);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from localStorage */
    setDevice(deviceType());
    if (n) setName(n);
    if (t) setTf(t);
    setAccent(ACCENT_ORDER[count % ACCENT_ORDER.length]);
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
      setTakes((ts) => [
        ...ts,
        { id: t.id, role: t.role, index: t.index, questionId: t.questionId, prompt: t.prompt, blob: t.blob, mime: t.mime, durationSec: t.durationSec, transcript: "", words: [], source: "none", status: "pending" },
      ]);
      void transcribe(t.id, t.blob, t.durationSec, t.liveText);
    },
    [transcribe],
  );

  const onRemove = useCallback((ids: string[]) => {
    setTakes((ts) => ts.filter((t) => !ids.includes(t.id)));
    ids.forEach((id) => pending.current.delete(id));
  }, []);

  const onDenied = useCallback((reason: "denied" | "unsupported" | "error") => {
    setBlocked(reason);
    setPhase("blocked");
  }, []);

  const swap = useCallback((i: number) => setSet((s) => swapQuestion(s, i, readList(LS.done))), []);
  const toCaptions = useCallback(() => setPhase("captions"), []);

  const reset = () => {
    setTakes([]);
    pending.current.clear();
    setResult(null);
    setRenderError(null);
    setShorts({});
    setSaved("no");
    subId.current = null;
  };

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    reset();
    const durationSec = (await probeDuration(file)) || 30;
    const id = newId("take");
    setTakes([{ id, role: "upload", index: 0, questionId: null, prompt: "Uploaded video", blob: file, mime: file.type || "video/mp4", durationSec, transcript: "", words: [], source: "none", status: "pending" }]);
    void transcribe(id, file, durationSec, "");
    setPhase("captions");
  };

  // ---- edit ----

  const intro = takes.filter((t) => t.role === "intro" || t.role === "upload");
  const answers: (CutAnswer & { questionId: string })[] = set
    .map((q, i) => ({ q, n: i + 1, ts: takes.filter((t) => t.role === "answer" && t.index === i + 1) }))
    .filter((a) => a.ts.length)
    .map((a) => ({ takes: a.ts.map(asRender), question: a.q.text, n: a.n, questionId: a.q.id }));
  const fullScenes = fullCut(intro.map(asRender), answers, set.length || 5);
  const fullSec = timelineSec(fullScenes);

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
    const ts = takesRef.current;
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
          deviceType: device,
          questionIds: set.map((q) => q.id),
          videoSec: video ? video.durationSec : 0,
          transcriptSource: source,
          video: video ? { mimeType: video.mime, bytes: video.blob.size, width: video.width, height: video.height } : null,
          segments: ts.map((t) => ({
            role: t.role,
            index: t.index,
            questionId: t.questionId,
            prompt: t.prompt,
            durationSec: t.durationSec,
            transcript: t.transcript,
            words: t.words,
            source: t.source,
          })),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setSaved("yes");
      pushList(
        LS.done,
        ts.map((t) => t.questionId).filter((x): x is string => !!x),
      );
      localStorage.setItem(LS.count, String(Number(localStorage.getItem(LS.count) || 0) + 1));
    } catch {
      setSaved("failed");
    }
  };

  const makeVideo = async () => {
    if (!card || busy.current) return;
    busy.current = true;
    const audio = primeAudio(); // inside the tap, so iOS lets sound through
    setPhase("render");
    setProgress(0);
    setRenderError(null);
    try {
      const out = await renderTimeline({ scenes: fullScenes, card, accent, audio, onProgress: setProgress });
      if (!out.blob.size) throw new Error("empty render");
      setResult(out);
      setPhase("done");
      void save(out);
    } catch (e) {
      setRenderError(e instanceof Error ? e.message : "render failed");
      setPhase("done");
      void save(null);
    } finally {
      busy.current = false;
      void audio.close().catch(() => undefined);
    }
  };

  const makeShort = async (a: CutAnswer) => {
    if (!card || busy.current) return;
    busy.current = true;
    const audio = primeAudio();
    setShorts((s) => ({ ...s, [a.n]: { status: "rendering", progress: 0 } }));
    try {
      const out = await renderTimeline({
        scenes: shortCut(a, set.length || 5),
        card,
        accent,
        audio,
        onProgress: (p) => setShorts((s) => ({ ...s, [a.n]: { status: "rendering", progress: p } })),
      });
      if (!out.blob.size) throw new Error("empty render");
      setShorts((s) => ({ ...s, [a.n]: { status: "ready", progress: 1, result: out } }));
    } catch {
      setShorts((s) => ({ ...s, [a.n]: { status: "failed", progress: 0 } }));
    } finally {
      busy.current = false;
      void audio.close().catch(() => undefined);
    }
  };

  const cardOnly = () => {
    setPhase("done");
    void save(null);
  };

  const resultUrl = useMemo(() => (result ? URL.createObjectURL(result.blob) : null), [result]);
  useEffect(
    () => () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    },
    [resultUrl],
  );

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2200);
  };
  const share = async (r: RenderResult, suffix: string) => {
    const out = await shareOrDownload(r.blob, `vimproof-${slug(name)}${suffix}.${extFor(r.mime)}`, "Proof of work");
    if (out === "downloaded") flash("Saved to your downloads.");
  };
  const shareCard = async () => {
    if (!card) return;
    const out = await shareOrDownload(await proofCardPng(card, accent), `proof-${slug(name)}.png`, "Proof of work");
    if (out === "downloaded") flash("Proof card saved.");
  };

  const startOver = () => {
    reset();
    setSet(pickSet(name, readList(LS.done)));
    setPhase("plan");
  };

  const anyShortBusy = Object.values(shorts).some((s) => s.status === "rendering");

  // ---- screens ----

  if (phase === "record") {
    return (
      <Recorder
        name={cleanName(name)}
        questions={set}
        useBrowserSpeech={!cfg.whisper}
        device={device}
        onTake={onTake}
        onRemove={onRemove}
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
          {device === "laptop" && laptopChoice !== "here" && <PhoneNudge open={laptopChoice === "phone"} onPhone={() => setLaptopChoice("phone")} onHere={() => setLaptopChoice("here")} />}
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
              setSet(pickSet(cleanName(name), readList(LS.done)));
              setPhase("plan");
            }}
          >
            <label className="eyebrow text-white/60" htmlFor="name">
              Your name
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

            <p className="eyebrow mt-8 text-white/60">Over</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {TIMEFRAMES.map((t) => (
                <button key={t.id} type="button" className="chip text-center" data-on={tf === t.id} onClick={() => setTf(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <p className="micro mt-5 border border-dashed border-petal/30 p-3 leading-relaxed text-white/55">
              Demo: you type your numbers. In the real version they come straight from payouts and you skip this step.
            </p>

            <div className="mt-auto pt-8">
              <button type="submit" className="btn btn-primary" disabled={!cleanName(name) || !amountCents}>
                Next
              </button>
            </div>
          </form>
        </>
      )}

      {phase === "plan" && (
        <>
          <TopBar onBack={() => setPhase("info")} right={<Wordmark className="h-7" />} />
          <div className="rise mt-6 flex flex-1 flex-col">
            <Eyebrow>Congrats, {cleanName(name).split(" ")[0]}</Eyebrow>
            <h1 className="heading mt-3 text-[46px]">Six short clips. Then we cut it.</h1>
            <p className="italic-sub mt-2 text-[18px] text-white/70">One intro, then your five questions. About 20 seconds each.</p>
            <Hairline className="my-6" />
            <ol className="flex flex-col gap-4" data-testid="plan">
              <li className="flex gap-4">
                <span className="impact w-8 text-[20px] text-petal/70">00</span>
                <span className="flex-1">
                  <span className="block text-[18px]">{INTRO.text}</span>
                  <span className="italic-sub block text-[15px] text-white/55">{INTRO.cue}</span>
                </span>
              </li>
              {set.map((q, i) => (
                <li key={q.id} className="flex gap-4" data-testid="plan-q">
                  <span className="impact w-8 text-[20px] text-petal/70">0{i + 1}</span>
                  <span className="flex-1 text-[18px] text-white/90">{q.text}</span>
                  <button type="button" onClick={() => swap(i)} className="micro self-start pt-1 text-petal/80 underline underline-offset-4" aria-label={`Swap question ${i + 1}`}>
                    Swap
                  </button>
                </li>
              ))}
            </ol>
            <p className="micro mt-6 text-white/45">Win or lose. Skip their name. You can swap any question.</p>

            <div className="mt-auto flex flex-col gap-3 pt-8">
              <Btn spear onClick={() => (canRecord() ? setPhase("record") : onDenied("unsupported"))} data-testid="ready">
                I&rsquo;m ready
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
          <TopBar onBack={() => setPhase("plan")} />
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
          takes={takes}
          set={set}
          whisper={cfg.whisper}
          speech={speechAvailable()}
          onEdit={(id, text) => {
            const t = takes.find((x) => x.id === id);
            if (!t) return;
            patchTake(id, { transcript: text, words: retime(t.words, text, t.durationSec), source: t.source === "none" ? "manual" : t.source });
          }}
          onBack={startOver}
          onNext={() => setPhase("review")}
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
              <p className="heading text-[26px]">Congrats, {card?.name.split(" ")[0]}</p>
              <p className="impact text-[34px]" style={{ color: ACCENT_TEXT[accent] }}>
                {card?.amount}
              </p>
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

          <div className="mt-6">
            <div className="flex items-baseline justify-between">
              <Eyebrow>The cut</Eyebrow>
              <span className="micro text-white/55">{Math.round(fullSec)}s</span>
            </div>
            <ol className="mt-3 flex flex-col gap-1 text-[16px] text-white/75" data-testid="cut">
              <li className="micro text-white/50">Proof of work · Congrats, {card?.name.split(" ")[0]}</li>
              {intro.length > 0 && <li>{intro[0].role === "upload" ? "Your video" : "Intro"}</li>}
              {answers.map((a) => (
                <li key={a.n} className="truncate">
                  <span className="text-petal">Q{a.n}</span> · {a.question}
                </li>
              ))}
              <li className="micro text-white/50">Proof card</li>
            </ol>
            {fullSec > STORY_MAX_SEC && (
              <p className="italic-sub mt-3 text-[15px] text-white/60">
                Over 60s, so Instagram splits it in your story. Post the full cut to Reels, and the one-question shorts to your story.
              </p>
            )}
          </div>

          <div className="mt-auto flex flex-col gap-3 pt-8">
            <Btn spear onClick={() => void makeVideo()} disabled={!takes.length} data-testid="make">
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
          <Eyebrow className="eyebrow-pulse">Cutting your video</Eyebrow>
          <p className="impact mt-4 text-[64px] text-petal">{Math.round(progress * 100)}%</p>
          <Progress value={progress} className="mt-4" />
          <p className="italic-sub mt-4 text-white/60">It plays through once in real time, about {Math.round(fullSec)} seconds. Keep this screen open.</p>
        </div>
      )}

      {phase === "done" && (
        <>
          <TopBar right={<Wordmark className="h-7" />} />
          <Eyebrow className="mt-4">{result ? "Ready to post" : "Proof card ready"}</Eyebrow>
          <h1 className="heading mt-3 text-[48px]">Earn your seat.</h1>
          <div className="mx-auto mt-5 aspect-[9/16] w-[72%] bg-card-black">
            {resultUrl ? (
              <video src={resultUrl} className="h-full w-full object-cover" controls playsInline data-testid="final-video" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              cardUrl && <img src={cardUrl} alt="Proof card" className="h-full w-full object-cover" />
            )}
          </div>
          {renderError && (
            <p className="italic-sub mt-4 text-[16px] text-white/65">
              This phone couldn&rsquo;t cut the video. Your proof card and raw clips are below, and your answers are saved.
            </p>
          )}
          <div className="mt-6 flex flex-col gap-3">
            {result && (
              <Btn spear onClick={() => void share(result, "")}>
                Share the full cut
              </Btn>
            )}
            <Btn variant={result ? "ghost" : "primary"} onClick={() => void shareCard()}>
              Save proof card
            </Btn>
            {renderError && takes[0] && (
              <Btn variant="ghost" onClick={() => takes.forEach((t, i) => download(t.blob, `vimproof-raw-${i + 1}.${extFor(t.mime)}`))}>
                Save raw clips
              </Btn>
            )}
          </div>

          {card && answers.length > 0 && (
            <div className="mt-8" data-testid="shorts">
              <Eyebrow>Shorts for your story</Eyebrow>
              <p className="italic-sub mt-1 text-[15px] text-white/55">One question each, under 60 seconds. Each one renders in real time.</p>
              <div className="mt-3 flex flex-col gap-2">
                {answers.map((a) => {
                  const st = shorts[a.n] ?? { status: "idle", progress: 0 };
                  return (
                    <div key={a.n} className="border border-petal/20 bg-black/20 p-3">
                      <p className="text-[16px]">
                        <span className="text-petal">Q{a.n}</span> · {a.question}
                      </p>
                      <div className="mt-2 flex items-center gap-3">
                        {st.status === "rendering" ? (
                          <Progress value={st.progress} />
                        ) : st.status === "ready" && st.result ? (
                          <button type="button" className="micro border border-petal px-3 py-2 text-petal" onClick={() => void share(st.result!, `-q${a.n}`)} data-testid={`short-share-${a.n}`}>
                            Share short
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="micro border border-petal/40 px-3 py-2 text-petal disabled:opacity-30"
                            disabled={anyShortBusy}
                            onClick={() => void makeShort(a)}
                            data-testid={`short-make-${a.n}`}
                          >
                            {st.status === "failed" ? "Try again" : "Make short"}
                          </button>
                        )}
                        <span className="micro ml-auto text-white/45">~{Math.round(timelineSec(shortCut(a)))}s</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <Btn variant="quiet" className="mt-6" onClick={startOver}>
            Record another
          </Btn>
          <p className="micro mt-2 text-center text-white/40" data-testid="saved">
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
  set: ProofQuestion[];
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
              {clipLabel(t)} · {Math.round(t.durationSec)}s · {t.role === "answer" ? (props.set[t.index - 1]?.text ?? t.prompt) : t.prompt}
            </p>
            <textarea
              className="mt-2 min-h-[88px] w-full resize-y border border-petal/25 bg-black/25 p-3 text-[17px] leading-snug text-white outline-none focus:border-petal"
              value={t.transcript}
              disabled={t.status === "pending"}
              placeholder={t.status === "pending" ? "Transcribing…" : "What you said…"}
              onChange={(e) => props.onEdit(t.id, e.target.value)}
              aria-label={`Caption for ${clipLabel(t)}`}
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

/** Laptop only: recommend the phone once, with a QR to hop over. Never blocks. */
function PhoneNudge(props: { open: boolean; onPhone: () => void; onHere: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}/proof`), []); // eslint-disable-line react-hooks/set-state-in-effect -- origin is client-only
  const svg = useMemo(() => (url ? renderSVG(url, { border: 2, whiteColor: "#F5F2EA", blackColor: "#011C3A" }) : ""), [url]);
  return (
    <section className="rise mt-4 border border-petal/40 bg-black/25 p-4" data-testid="phone-nudge">
      <Eyebrow>Best on your phone</Eyebrow>
      <p className="mt-2 text-[17px] leading-snug text-white/80">Story clips are vertical, phone footage just looks right.</p>
      {props.open && (
        <div className="mt-4 flex items-center gap-4" data-testid="phone-qr">
          <div className="w-[132px] shrink-0 [&>svg]:h-auto [&>svg]:w-full" role="img" aria-label="QR code to open VimProof on your phone" dangerouslySetInnerHTML={{ __html: svg }} />
          <div className="min-w-0">
            <p className="micro text-white/55">Scan with your phone camera, or open:</p>
            <p className="mt-1 break-all text-[16px] text-petal">{url.replace(/^https?:\/\//, "")}</p>
          </div>
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        {!props.open && (
          <button type="button" className="chip text-center" onClick={props.onPhone}>
            Switch to phone
          </button>
        )}
        <button type="button" className={`chip text-center ${props.open ? "col-span-2" : ""}`} onClick={props.onHere} data-testid="use-laptop">
          Use this laptop
        </button>
      </div>
    </section>
  );
}
