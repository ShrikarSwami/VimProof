"use client";
// VimProof: stats (demo) -> six clips, one per question, inside a 9:16 frame -> processing -> final video.
// Every screen sits in the same centered frame (Stage). The final screen sends it to the boss or saves it.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Btn, Eyebrow, Progress, Wordmark } from "@/components/ui";
import { formatMoney, newId, parseAmountToCents, payPeriod, TIMEFRAMES, timeframeLine, cleanName, isTestName } from "@/lib/format";
import { pickSet, STORY_MAX_SEC, swapQuestion, type ProofQuestion } from "@/lib/questions";
import { retime } from "@/lib/captions";
import type { TranscriptSource, Word } from "@/lib/types";
import { CONSENT } from "@/lib/legal";
import { canRecord, deviceType, download, extFor, probeDuration, shareOrDownload, type DeviceType } from "@/lib/client/media";
import { renderSVG } from "uqr";
import { transcribeVideo } from "@/lib/client/audio";
import { releaseSpeech, warmSpeech } from "@/lib/client/speech";
import { proofCardPng, type Accent, type CardData } from "@/lib/client/proofcard";
import { fullCut, primeAudio, renderTimeline, shortCut, timelineSec, type CutAnswer, type RenderResult, type RenderTake } from "@/lib/client/render";
import Studio, { type RecordedTake } from "./Studio";
import { Stage } from "./Stage";
import { useWide } from "./useWide";
import { clipLabel, type ClientConfig, type ClientTake } from "./types";

type Phase = "info" | "studio" | "blocked" | "processing" | "final" | "captions";
type ShortState = { status: "idle" | "rendering" | "ready" | "failed"; progress: number; result?: RenderResult };
type Share = { status: "idle" | "uploading" | "ready" | "failed"; url?: string };

const LS = { done: "vp_done", name: "vp_name", tf: "vp_tf", count: "vp_count" };
const ACCENT_ORDER: Accent[] = ["green", "gold", "purple", "white"];
const VIDEO_MAX_BYTES = 50 * 1024 * 1024; // matches the server and the storage bucket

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
type ReadyFor = (id: string) => () => Promise<Word[]>;

/** The edit, from whatever takes exist right now. readyFor lets the encoder start before every caption is in. */
function buildCut(takes: ClientTake[], set: ProofQuestion[], readyFor?: ReadyFor) {
  const asRender = (t: ClientTake): RenderTake => ({ blob: t.blob, words: t.words, durationSec: t.durationSec, fit: t.fit, aspect: t.aspect, zoom: t.zoom, ready: readyFor?.(t.id) });
  const intro = takes.filter((t) => t.role === "intro" || t.role === "upload");
  const answers: (CutAnswer & { questionId: string })[] = set
    .map((q, i) => ({ q, n: i + 1, ts: takes.filter((t) => t.role === "answer" && t.index === i + 1) }))
    .filter((a) => a.ts.length)
    .map((a) => ({ takes: a.ts.map(asRender), question: a.q.text, n: a.n, questionId: a.q.id }));
  return { intro, answers, scenes: fullCut(intro.map(asRender), answers, set.length || 5) };
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

function canShareFile(file: File) {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  return !!nav.share && !!nav.canShare?.({ files: [file] });
}

export default function ProofFlow() {
  const [cfg, setCfg] = useState<ClientConfig>({ whisper: false, store: "file", bookingUrl: "" });
  const [phase, setPhase] = useState<Phase>("info");
  const [name, setName] = useState("");
  const [amountText, setAmountText] = useState("");
  const [tf, setTf] = useState("week");
  const [set, setSet] = useState<ProofQuestion[]>([]);
  const [blocked, setBlocked] = useState<"denied" | "unsupported" | "error">("denied");
  const [takes, setTakesState] = useState<ClientTake[]>([]);
  const [accent, setAccent] = useState<Accent>("green");
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [shorts, setShorts] = useState<Record<number, ShortState>>({});
  const [saved, setSaved] = useState<"no" | "saving" | "yes" | "failed">("no");
  const [share, setShare] = useState<Share>({ status: "idle" });
  const [showLink, setShowLink] = useState(false);
  const [agreed, setAgreed] = useState(false); // playbook + video consent, never pre-ticked
  const [toast, setToast] = useState<string | null>(null);
  const [device, setDevice] = useState<DeviceType>("phone"); // real value set on mount, never at prerender
  const [nudgeOff, setNudgeOff] = useState(false);
  const wide = useWide();

  const subId = useRef<string | null>(null); // made on first save, never during prerender
  // Takes live in a ref too, so async steps (transcripts, the cut) always read the latest.
  const takesRef = useRef<ClientTake[]>([]);
  const pending = useRef(new Map<string, Promise<void>>()); // transcriptions still running
  const uploadRef = useRef<Promise<string | null> | null>(null);
  const audioRef = useRef<AudioContext | null>(null); // unlocked inside the last tap
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = useRef(false); // one render at a time

  useEffect(() => releaseSpeech, []);

  // On-device captions: start loading the speech model as the camera opens, not after the first clip.
  const [cfgLoaded, setCfgLoaded] = useState(false);
  useEffect(() => {
    if (phase === "studio" && cfgLoaded && !cfg.whisper) warmSpeech();
  }, [phase, cfgLoaded, cfg.whisper]);

  // A refresh starts over from the home page, not halfway in on the name and amount form. A full page load, so
  // the "reload" record is replaced and tapping Post your proof afterwards opens the flow normally.
  useEffect(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type === "reload") window.location.replace("/");
  }, []);

  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((c: ClientConfig) => {
        setCfg(c);
        setCfgLoaded(true);
      })
      .catch(() => undefined);
    const n = localStorage.getItem(LS.name);
    const t = localStorage.getItem(LS.tf);
    const count = Number(localStorage.getItem(LS.count) || 0);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from localStorage */
    setDevice(deviceType());
    if (n && isTestName(n)) localStorage.removeItem(LS.name);
    else if (n) setName(n);
    if (t) setTf(t);
    setAccent(ACCENT_ORDER[count % ACCENT_ORDER.length]);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const amountCents = parseAmountToCents(amountText);
  const firstName = cleanName(name).split(" ")[0] || "You";
  // payPeriod reads today's date, so the card is only built on the client, after the info step.
  const makeCard = useCallback(
    (): CardData => ({ name: cleanName(name) || "Your Name", amount: amountCents ? formatMoney(amountCents) : "$0", period: payPeriod(tf), workLine: timeframeLine(tf) }),
    [name, amountCents, tf],
  );
  const needsCard = phase === "final" || phase === "processing" || phase === "captions";
  const card = useMemo(() => (needsCard ? makeCard() : null), [needsCard, makeCard]);

  // ---- takes + transcription ----

  const updateTakes = useCallback((fn: (ts: ClientTake[]) => ClientTake[]) => {
    takesRef.current = fn(takesRef.current);
    setTakesState(takesRef.current);
  }, []);
  const patchTake = useCallback((id: string, patch: Partial<ClientTake>) => updateTakes((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t))), [updateTakes]);

  const transcribe = useCallback(
    (id: string, blob: Blob) => {
      const job = transcribeVideo(blob, cfg.whisper)
        .then(({ words, text, source, durationSec }) => patchTake(id, { words, originalWords: words, transcript: text, source, durationSec, status: "done" }))
        .catch(() => patchTake(id, { source: "manual", status: "done" }))
        .finally(() => pending.current.delete(id));
      pending.current.set(id, job);
    },
    [cfg.whisper, patchTake],
  );

  const onTake = useCallback(
    (t: RecordedTake) => {
      updateTakes((ts) => [
        ...ts,
        { id: t.id, role: t.role, index: t.index, questionId: t.questionId, prompt: t.prompt, blob: t.blob, mime: t.mime, durationSec: t.durationSec, fit: t.fit, aspect: t.aspect, zoom: t.zoom, transcript: "", words: [], source: "none", status: "pending" },
      ]);
      transcribe(t.id, t.blob);
    },
    [transcribe, updateTakes],
  );

  const onRemove = useCallback((ids: string[]) => updateTakes((ts) => ts.filter((t) => !ids.includes(t.id))), [updateTakes]);

  const onDenied = useCallback((reason: "denied" | "unsupported" | "error") => {
    setBlocked(reason);
    setPhase("blocked");
  }, []);

  const swap = useCallback((i: number) => setSet((s) => swapQuestion(s, i, readList(LS.done))), []);

  const reset = () => {
    updateTakes(() => []);
    pending.current.clear();
    releaseSpeech();
    setResult(null);
    setShorts({});
    setSaved("no");
    setShare({ status: "idle" });
    setShowLink(false);
    uploadRef.current = null;
    subId.current = null;
  };

  // ---- save, upload, cut ----

  const save = async (video: RenderResult | null, path?: string): Promise<boolean> => {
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
          consent: agreed,
          questionIds: set.map((q) => q.id),
          videoSec: video ? video.durationSec : 0,
          transcriptSource: source,
          video: video ? { mimeType: video.mime, bytes: video.blob.size, width: video.width, height: video.height, path } : null,
          segments: ts.map((t) => ({ role: t.role, index: t.index, questionId: t.questionId, prompt: t.prompt, durationSec: t.durationSec, transcript: t.transcript, words: t.words, source: t.source })),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setSaved("yes");
      if (!path) {
        pushList(LS.done, ts.map((t) => t.questionId).filter((x): x is string => !!x));
        localStorage.setItem(LS.count, String(Number(localStorage.getItem(LS.count) || 0) + 1));
      }
      return true;
    } catch {
      setSaved("failed");
      return false;
    }
  };

  /** Upload the finished video straight to storage, so the boss gets a link. Returns the stored path. */
  const upload = async (out: RenderResult): Promise<string | null> => {
    if (out.blob.size > VIDEO_MAX_BYTES || !subId.current) {
      setShare({ status: "failed" });
      return null;
    }
    setShare({ status: "uploading" });
    try {
      const t = await fetch("/api/videos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: subId.current, mime: out.mime, bytes: out.blob.size }),
      });
      if (!t.ok) throw new Error(String(t.status));
      const target = (await t.json()) as { url: string; headers: Record<string, string>; path: string };
      const put = await fetch(target.url, { method: "PUT", headers: target.headers, body: out.blob });
      if (!put.ok) throw new Error(String(put.status));
      setShare({ status: "ready", url: `${location.origin}/v/${subId.current}` });
      return target.path;
    } catch {
      setShare({ status: "failed" });
      return null;
    }
  };

  const finish = async (out: RenderResult) => {
    if (!(await save(out))) return; // transcripts land first, even if the upload fails
    uploadRef.current = upload(out);
    const path = await uploadRef.current;
    if (path) await save(out, path);
  };

  const cut = async () => {
    if (busy.current) return;
    busy.current = true;
    const audio = audioRef.current ?? primeAudio();
    audioRef.current = null;
    const cardData = makeCard();
    setResult(null);
    setShare({ status: "idle" });
    setShowLink(false);
    setShorts({});
    setProgress(0);
    // Captions and the cut run at the same time: the encoder starts on the opener right away and only waits
    // at a clip whose captions aren't written yet.
    const readyFor: ReadyFor = (id) => async () => {
      await pending.current.get(id);
      return takesRef.current.find((t) => t.id === id)?.words ?? [];
    };
    void Promise.all([...pending.current.values()]).then(() => releaseSpeech());
    try {
      const out = await renderTimeline({ scenes: buildCut(takesRef.current, set, readyFor).scenes, card: cardData, accent, audio, onProgress: setProgress });
      if (!out.blob.size) throw new Error("empty render");
      setResult(out);
      setPhase("final");
      void finish(out);
    } catch (e) {
      console.warn("cut failed", e);
      setPhase("final");
      void save(null);
    } finally {
      busy.current = false;
      void audio.close().catch(() => undefined);
    }
  };

  /** Called inside a tap, so audio unlocks on iOS. */
  const startCut = () => {
    audioRef.current = primeAudio();
    // Not releaseSpeech() here: clips still being captioned would hang to their 60s timeout. cut() frees it.
    setPhase("processing");
    void cut();
  };

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    reset();
    const durationSec = (await probeDuration(file)) || 30;
    const id = newId("take");
    updateTakes(() => [{ id, role: "upload", index: 0, questionId: null, prompt: "Uploaded video", blob: file, mime: file.type || "video/mp4", durationSec, transcript: "", words: [], source: "none", status: "pending" }]);
    transcribe(id, file);
    setPhase("processing");
    void cut();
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

  // Proof card image: the fallback when a phone can't cut the video, and the "Save proof card" file.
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

  const resultUrl = useMemo(() => (result ? URL.createObjectURL(result.blob) : null), [result]);
  useEffect(
    () => () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    },
    [resultUrl],
  );

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2600);
  };
  const fileName = (r: RenderResult, suffix = "") => `vimproof-${slug(name)}${suffix}.${extFor(r.mime)}`;

  // Phone: the share sheet with the video file (Messages, WhatsApp, Mail). Laptop: a link on the clipboard.
  // If neither works, the file downloads so it can be attached by hand.
  const sendToBoss = async () => {
    if (!result) return;
    const file = new File([result.blob], fileName(result), { type: result.mime });
    const text = `${cleanName(name)}: ${card?.amount ?? ""} ${card?.period ?? ""}. Proof of work.`.trim();
    if (device === "phone" && canShareFile(file)) {
      try {
        await navigator.share({ files: [file], title: "Proof of work", text });
        return;
      } catch (e) {
        if ((e as DOMException)?.name === "AbortError") return;
      }
    }
    if (share.status === "uploading") flash("Making your link…");
    const path = share.status === "ready" ? "ready" : uploadRef.current ? await uploadRef.current : null;
    const link = share.url ?? (path && subId.current ? `${location.origin}/v/${subId.current}` : null);
    if (link) {
      setShowLink(true);
      flash((await copyText(link)) ? "Link copied. Paste it to your boss." : "Here's your link. Copy it to your boss.");
      return;
    }
    if (canShareFile(file)) {
      try {
        await navigator.share({ files: [file], title: "Proof of work", text });
        return;
      } catch (e) {
        if ((e as DOMException)?.name === "AbortError") return;
      }
    }
    download(result.blob, fileName(result));
    flash("Saved. Attach it to a text or email to your boss.");
  };

  const saveVideo = () => {
    if (!result) return;
    download(result.blob, fileName(result));
    flash(device === "phone" ? "Saved to your downloads." : "Saved to your computer.");
  };
  const shareShort = async (r: RenderResult, suffix: string) => {
    const out = await shareOrDownload(r.blob, fileName(r, suffix), "Proof of work");
    if (out === "downloaded") flash("Saved to your downloads.");
  };
  const shareCard = async () => {
    if (!card) return;
    const out = await shareOrDownload(await proofCardPng(card, accent), `proof-${slug(name)}.png`, "Proof of work");
    if (out === "downloaded") flash("Proof card saved.");
  };

  const recordAnother = () => {
    reset();
    setSet(pickSet(cleanName(name), readList(LS.done)));
    setPhase("studio");
  };

  const toInfo = () => {
    reset();
    setPhase("info");
  };

  const nudge = device === "laptop" && !nudgeOff ? <PhoneNudge compact={!wide} onHere={() => setNudgeOff(true)} /> : null;
  const { answers } = buildCut(takes, set);
  const anyShortBusy = Object.values(shorts).some((s) => s.status === "rendering");

  // ---- screens ----

  let screen: ReactNode = null;

  if (phase === "studio") {
    screen = (
      <Studio
        name={cleanName(name)}
        amount={amountCents ? formatMoney(amountCents) : "$0"}
        accent={accent}
        questions={set}
        device={device}
        nudge={nudge}
        onTake={onTake}
        onRemove={onRemove}
        onSwap={swap}
        onDenied={onDenied}
        onUpload={() => fileInput.current?.click()}
        onExit={toInfo}
        onDone={startCut}
      />
    );
  }

  if (phase === "info") {
    screen = (
      <Stage
        top={
          <div className="flex h-9 items-center justify-between">
            {/* A link, not history.back(): opened from a text or the QR code, the tab has nowhere to go back to. */}
            <Link href="/" className="micro -ml-2 px-2 py-2 text-white/60" aria-label="Back" data-testid="proof-back">
              ← Back
            </Link>
            <Wordmark className="h-6" />
          </div>
        }
        aside={
          <div className="rise">
            <Wordmark className="h-8" />
            <Eyebrow className="mt-10">Proof of work</Eyebrow>
            <h2 className="heading mt-3 text-[64px] leading-[0.92]">Earn your seat.</h2>
            <p className="italic-sub mt-4 text-[19px] leading-snug text-white/65">
              Six short clips. An intro, then five questions. We cut it into one vertical video with captions and your number on it.
            </p>
            <Link href="/" className="micro mt-8 text-white/45 underline underline-offset-4">
              ← Back
            </Link>
          </div>
        }
        side={wide ? nudge : undefined}
        below={!wide ? nudge : undefined}
      >
        <InfoForm
          name={name}
          setName={setName}
          amountText={amountText}
          setAmountText={setAmountText}
          amountCents={amountCents}
          tf={tf}
          setTf={setTf}
          agreed={agreed}
          setAgreed={setAgreed}
          onNext={() => {
            if (isTestName(name)) localStorage.removeItem(LS.name);
            else localStorage.setItem(LS.name, cleanName(name));
            localStorage.setItem(LS.tf, tf);
            setSet(pickSet(cleanName(name), readList(LS.done)));
            if (canRecord()) setPhase("studio");
            else onDenied("unsupported");
          }}
        />
      </Stage>
    );
  }

  if (phase === "blocked") {
    screen = (
      <Stage top={<Wordmark className="h-6" />}>
        <div className="absolute inset-0 flex flex-col overflow-y-auto bg-prussian px-[7cqw] py-[8cqw]">
          <Eyebrow>{blocked === "denied" ? "Camera blocked" : "Camera unavailable"}</Eyebrow>
          <h1 className="heading mt-4 text-[clamp(30px,11cqw,52px)] leading-[0.95]">{blocked === "denied" ? "Let it see you." : "This browser can't record."}</h1>
          {blocked === "denied" ? (
            <div className="mt-4 flex flex-col gap-3 text-[17px] text-white/75">
              <p>
                <b className="text-white">iPhone:</b> Settings → Apps → Safari → Camera and Microphone → Allow. Then come back and tap Try again.
              </p>
              <p>
                <b className="text-white">Android:</b> tap the lock icon next to the address, turn on Camera and Microphone.
              </p>
              <p>
                <b className="text-white">Laptop:</b> click the camera icon in the address bar and allow it.
              </p>
            </div>
          ) : (
            <p className="mt-4 text-[17px] text-white/75">Open this link in Safari or Chrome. Or record with your camera app and upload it here.</p>
          )}
          <div className="mt-auto flex flex-col gap-3 pt-8">
            {blocked !== "unsupported" && <Btn onClick={() => setPhase("studio")}>Try again</Btn>}
            <Btn variant={blocked === "unsupported" ? "primary" : "ghost"} onClick={() => fileInput.current?.click()}>
              Upload a video
            </Btn>
            <Btn variant="quiet" onClick={toInfo}>
              Start over
            </Btn>
          </div>
        </div>
      </Stage>
    );
  }

  if (phase === "processing") {
    // Captions and the cut run together, so one number covers both: the encoder's progress.
    const captioned = takes.filter((t) => t.status === "done").length;
    const pct = Math.round(progress * 100);
    const R = 54;
    const C = 2 * Math.PI * R;
    screen = (
      <Stage top={<Wordmark className="h-6" />} aside={<Wordmark className="h-8" />}>
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-prussian px-[8cqw] text-center" data-testid="processing">
          {/* Loading circle: a petal ring that fills with the build, the percent inside, a slow spin so it never looks stuck. */}
          <div className="relative aspect-square w-[52%]" role="progressbar" aria-label="Building your video" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} data-testid="build-ring">
            <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(229,211,199,0.15)" strokeWidth="6" />
              <circle cx="60" cy="60" r={R} fill="none" stroke="#E5D3C7" strokeWidth="6" strokeDasharray={`${Math.max(0.02, progress) * C} ${C}`} className="transition-[stroke-dasharray] duration-300 ease-out" />
            </svg>
            <svg viewBox="0 0 120 120" className="build-spin absolute inset-0 h-full w-full" aria-hidden="true">
              <circle cx="60" cy="6" r="3.2" fill="#FFFFFF" />
            </svg>
            <p className="impact absolute inset-0 flex items-center justify-center text-[clamp(40px,14cqw,68px)] leading-none text-white tabular-nums" data-testid="build-pct">
              {pct}%
            </p>
          </div>
          <h2 className="heading mt-[8cqw] text-[clamp(30px,10cqw,48px)] leading-none text-white">Building your video</h2>
          {/* Load bar under the ring: same progress, thick petal on navy. Decorative; the ring is the progressbar. */}
          <div className="mt-[4cqw] h-3 w-full border border-petal/40 bg-white/5" aria-hidden="true" data-testid="build-bar">
            <div className="h-full bg-petal transition-[width] duration-500 ease-out" style={{ width: `${Math.max(3, pct)}%` }} />
          </div>
          <ol className="mt-[6cqw] flex w-full flex-col gap-2 text-left text-[16px] text-white/70">
            <li className="flex justify-between">
              <span>Clips in</span>
              <span className="text-white">{takes.length}</span>
            </li>
            <li className="flex justify-between">
              <span>Captions</span>
              <span className={captioned === takes.length ? "text-white" : "text-petal"}>{captioned === takes.length ? "Done" : `${captioned} of ${takes.length}`}</span>
            </li>
            <li className="flex justify-between">
              <span>Video + proof card</span>
              <span className={pct >= 100 ? "text-white" : "text-petal"}>{pct >= 100 ? "Done" : "Building…"}</span>
            </li>
          </ol>
          <p className="italic-sub mt-[7cqw] text-[16px] text-white/70">Keep this screen open.</p>
        </div>
      </Stage>
    );
  }

  if (phase === "captions") {
    screen = (
      <Stage top={<Wordmark className="h-6" />}>
        <Captions
          takes={takes}
          set={set}
          onEdit={(id, text) => {
            const t = takesRef.current.find((x) => x.id === id);
            if (!t) return;
            patchTake(id, { transcript: text, words: retime(t.originalWords ?? [], text, t.durationSec), source: t.source === "none" ? "manual" : t.source });
          }}
          onBack={() => setPhase("final")}
          onNext={startCut}
        />
      </Stage>
    );
  }

  if (phase === "final") {
    const primary = (
      <div className="flex flex-col gap-3">
        {result ? (
          <>
            <Btn spear onClick={() => void sendToBoss()} data-testid="send-boss">
              Send to boss
            </Btn>
            <Btn variant="ghost" onClick={saveVideo} data-testid="save-video">
              {device === "phone" ? "Save to phone" : "Save to computer"}
            </Btn>
          </>
        ) : (
          <>
            <p className="italic-sub text-[16px] text-white/65">This device couldn&rsquo;t cut the video. Your proof card and raw clips are here, and your answers are saved.</p>
            <Btn onClick={() => void shareCard()}>Save proof card</Btn>
            {takes[0] && (
              <Btn variant="ghost" onClick={() => takes.forEach((t, i) => download(t.blob, `vimproof-raw-${i + 1}.${extFor(t.mime)}`))}>
                Save raw clips
              </Btn>
            )}
          </>
        )}
        {showLink && share.url && (
          <div className="border border-petal/40 bg-prussian/30 p-3" data-testid="share-link-box">
            <p className="micro text-white/55">Link for your boss</p>
            <div className="mt-2 flex items-center gap-2">
              <input readOnly value={share.url} className="min-w-0 flex-1 bg-transparent text-[15px] text-petal outline-none" onFocus={(e) => e.currentTarget.select()} data-testid="share-link" />
              <button type="button" className="micro border border-petal/50 px-3 py-2 text-petal" onClick={() => void copyText(share.url!).then((ok) => ok && flash("Link copied."))}>
                Copy
              </button>
            </div>
          </div>
        )}
        <p className="micro text-center text-white/40" data-testid="saved">
          {saved === "saving" ? "Saving…" : saved === "yes" ? "Saved to the playbook" : saved === "failed" ? "Couldn't save. Check your signal." : ""}
        </p>
        <p className="micro -mt-2 text-center text-white/30" data-testid="share-status">
          {share.status === "uploading" ? "Making a link…" : share.status === "ready" ? "Link ready" : ""}
        </p>
        {saved === "failed" && (
          <Btn variant="quiet" onClick={() => void save(result)}>
            Try saving again
          </Btn>
        )}
      </div>
    );

    const extras = (
      <div className="flex flex-col gap-3">
        {result && (
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <button type="button" className="micro text-white/60 underline underline-offset-4" onClick={() => void shareCard()}>
              Save proof card
            </button>
            <button type="button" className="micro text-white/60 underline underline-offset-4" onClick={() => setPhase("captions")} data-testid="fix-captions">
              Fix captions
            </button>
          </div>
        )}
        {result && card && answers.length > 0 && (
          <div className="mt-3" data-testid="shorts">
            <Eyebrow>Shorts for your story</Eyebrow>
            <p className="italic-sub mt-1 text-[15px] text-white/55">
              One question per short.{timelineSec(buildCut(takes, set).scenes) > STORY_MAX_SEC ? " The full cut is over 60s, so post it to Reels and these to your story." : ""}
            </p>
            <div className="mt-3 flex flex-col gap-2">
              {answers.map((a) => {
                const st = shorts[a.n] ?? { status: "idle", progress: 0 };
                return (
                  <div key={a.n} className="border border-white/10 bg-white/[0.03] p-3">
                    <p className="text-[15px] leading-snug">
                      <span className="text-petal">Q{a.n}</span> · {a.question}
                    </p>
                    <div className="mt-2 flex items-center gap-3">
                      {st.status === "rendering" ? (
                        <Progress value={st.progress} />
                      ) : st.status === "ready" && st.result ? (
                        <button type="button" className="micro border border-petal px-3 py-2 text-petal" onClick={() => void shareShort(st.result!, `-q${a.n}`)} data-testid={`short-share-${a.n}`}>
                          Share short
                        </button>
                      ) : (
                        <button type="button" className="micro border border-petal/40 px-3 py-2 text-petal disabled:opacity-30" disabled={anyShortBusy} onClick={() => void makeShort(a)} data-testid={`short-make-${a.n}`}>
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
        <div className="mt-2 flex items-center justify-between">
          <button type="button" className="micro text-white/60 underline underline-offset-4" onClick={recordAnother}>
            Record another
          </button>
          <Link href="/" className="micro text-white/40">
            Home
          </Link>
        </div>
      </div>
    );

    screen = (
      <Stage
        scroll
        top={
          <div className="flex h-9 items-center justify-between">
            <Eyebrow>{result ? `Ready, ${firstName}` : "Proof card ready"}</Eyebrow>
            <Wordmark className="h-6" />
          </div>
        }
        aside={
          <div className="rise">
            <Wordmark className="h-8" />
            <Eyebrow className="mt-10">{result ? "Ready to send" : "Proof card ready"}</Eyebrow>
            <h2 className="heading mt-3 text-[64px] leading-[0.92]">Earn your seat.</h2>
            <p className="impact mt-5 text-[72px] leading-none text-petal">{card?.amount}</p>
            <p className="micro mt-2 text-white/50">{card?.period}</p>
          </div>
        }
        side={wide ? <div className="rise flex flex-col gap-6">{primary}{extras}</div> : undefined}
        below={wide ? undefined : <div className="flex flex-col gap-6">{primary}{extras}</div>}
      >
        {resultUrl ? (
          <video src={`${resultUrl}#t=1.4`} className="absolute inset-0 h-full w-full bg-prussian object-cover" controls playsInline data-testid="final-video" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          cardUrl && <img src={cardUrl} alt="Proof card" className="absolute inset-0 h-full w-full object-cover" />
        )}
      </Stage>
    );
  }

  return (
    <main>
      {screen}
      <input ref={fileInput} type="file" accept="video/*" className="hidden" onChange={(e) => void onUpload(e.target.files?.[0])} data-testid="upload" />
      {toast && (
        <div className="micro fixed inset-x-0 bottom-8 z-30 mx-auto w-fit max-w-[90vw] bg-petal px-4 py-3 text-center text-prussian" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}

function InfoForm(props: {
  name: string;
  setName: (v: string) => void;
  amountText: string;
  setAmountText: (v: string) => void;
  amountCents: number | null;
  tf: string;
  setTf: (v: string) => void;
  agreed: boolean;
  setAgreed: (v: boolean) => void;
  onNext: () => void;
}) {
  const { name, amountCents, agreed } = props;
  return (
    <form
      className="absolute inset-0 flex flex-col overflow-y-auto bg-prussian px-[7cqw] pb-[6cqw] pt-[6cqw]"
      onSubmit={(e) => {
        e.preventDefault();
        if (cleanName(name) && amountCents && agreed) props.onNext();
      }}
    >
      <Eyebrow>Proof of work</Eyebrow>
      <h1 className="heading mt-2 text-[clamp(30px,10.5cqw,52px)] leading-[0.95]">What hit the account?</h1>

      <label className="eyebrow mt-[5cqw] text-white/60" htmlFor="name">
        Your name
      </label>
      <input id="name" className="field mt-1" value={name} onChange={(e) => props.setName(e.target.value)} placeholder="Your Name" autoComplete="name" autoCapitalize="words" enterKeyHint="next" />

      <label className="eyebrow mt-[5cqw] text-white/60" htmlFor="amount">
        Amount
      </label>
      <div className="mt-1 flex items-baseline border-b border-petal/40 focus-within:border-petal">
        <span className="impact text-[clamp(32px,11cqw,56px)] text-petal">$</span>
        <input
          id="amount"
          className="impact w-full bg-transparent py-1 text-[clamp(40px,15cqw,72px)] text-petal outline-none placeholder:text-petal/25"
          value={props.amountText}
          onChange={(e) => props.setAmountText(e.target.value.replace(/[^\d.,kKmM]/g, ""))}
          onBlur={() => amountCents && props.setAmountText((amountCents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 }))}
          inputMode="decimal"
          placeholder="0"
          aria-label="Amount in dollars"
          enterKeyHint="done"
        />
      </div>

      <p className="eyebrow mt-[5cqw] text-white/60">Over</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {TIMEFRAMES.map((t) => (
          <button key={t.id} type="button" className="chip text-center" data-on={props.tf === t.id} onClick={() => props.setTf(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <p className="micro mt-[4cqw] leading-relaxed text-white/45">Demo: you type it. The real version pulls it from payouts.</p>

      <label className="consent mt-[5cqw] shrink-0">
        <input type="checkbox" checked={agreed} onChange={(e) => props.setAgreed(e.target.checked)} data-testid="proof-consent" />
        <span>
          {CONSENT.proof} <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
        </span>
      </label>

      <div className="mt-auto pt-[5cqw]">
        <button type="submit" className="btn btn-primary" disabled={!cleanName(name) || !amountCents || !agreed}>
          {!cleanName(name) ? "Add your name" : !amountCents ? "Add the amount" : !agreed ? "Tick the box above" : "Next"}
        </button>
      </div>
    </form>
  );
}

function Captions(props: { takes: ClientTake[]; set: ProofQuestion[]; onEdit: (id: string, text: string) => void; onBack: () => void; onNext: () => void }) {
  const { takes } = props;
  const busy = takes.some((t) => t.status === "pending");
  return (
    <div className="absolute inset-0 flex flex-col overflow-y-auto bg-prussian px-[6cqw] py-[6cqw]">
      <button type="button" onClick={props.onBack} className="micro self-start text-white/60">
        ← Back to the video
      </button>
      <Eyebrow className="mt-4">Captions</Eyebrow>
      <h1 className="heading mt-2 text-[clamp(28px,10cqw,48px)] leading-[0.95]">Fix your words.</h1>
      <p className="italic-sub mt-2 text-[16px] text-white/60">Change anything it heard wrong, then re-cut. Typed words use estimated timing.</p>
      <div className="mt-5 flex flex-col gap-5">
        {takes.map((t) => (
          <div key={t.id}>
            <p className="micro text-white/50">
              {clipLabel(t)} · {Math.round(t.durationSec)}s · {t.role === "answer" ? (props.set[t.index - 1]?.text ?? t.prompt) : t.prompt}
            </p>
            <textarea
              className="mt-2 min-h-[84px] w-full resize-y border border-petal/25 bg-prussian/25 p-3 text-[16px] leading-snug text-white outline-none focus:border-petal"
              value={t.transcript}
              disabled={t.status === "pending"}
              placeholder={t.status === "pending" ? "Transcribing…" : "What you said…"}
              onChange={(e) => props.onEdit(t.id, e.target.value)}
              aria-label={`Caption for ${clipLabel(t)}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-auto pt-6">
        <Btn spear onClick={props.onNext} disabled={busy} data-testid="recut">
          Re-cut the video
        </Btn>
      </div>
    </div>
  );
}

/** Laptop only: recommend the phone, with a QR to hop over. Never blocks. */
function PhoneNudge({ compact, onHere }: { compact: boolean; onHere: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}/proof`), []); // eslint-disable-line react-hooks/set-state-in-effect -- origin is client-only
  const svg = useMemo(() => (url ? renderSVG(url, { border: 2, whiteColor: "#F5F2EA", blackColor: "#011C3A" }) : ""), [url]);
  const qr = (
    <div
      className={`${compact ? "w-[84px]" : "w-[148px]"} shrink-0 [&>svg]:h-auto [&>svg]:w-full`}
      role="img"
      aria-label="QR code to open VimProof on your phone"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
  return (
    <section className={`rise border border-petal/30 bg-white/[0.03] ${compact ? "p-3" : "p-5"}`} data-testid="phone-nudge">
      <Eyebrow>Best on your phone</Eyebrow>
      <p className={`mt-2 leading-snug text-white/80 ${compact ? "text-[15px]" : "text-[18px]"}`}>Story clips are vertical, phone footage just looks right.</p>
      <div className={`flex items-center gap-4 ${compact ? "mt-2" : "mt-4"}`} data-testid="phone-qr">
        {qr}
        <div className="min-w-0">
          <p className="micro text-white/55">Scan with your phone camera, or open:</p>
          <p className="mt-1 break-all text-[15px] text-petal">{url.replace(/^https?:\/\//, "")}</p>
        </div>
      </div>
      <button type="button" className={`micro text-white/60 underline underline-offset-4 ${compact ? "mt-2" : "mt-4"}`} onClick={onHere} data-testid="use-laptop">
        Continue here anyway
      </button>
    </section>
  );
}
