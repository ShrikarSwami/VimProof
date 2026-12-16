"use client";
// Recording, one clip per question, inside the 9:16 frame: prompt -> record -> watch it back -> keep or retake.
// Intro (15s cap) then 5 questions (45s cap). The camera opens once for all six.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode, type TouchEvent } from "react";
import { Btn, Eyebrow, Wordmark } from "@/components/ui";
import ReadAloud from "@/components/ReadAloud";
import { ANSWER_CAP_SEC, ANSWER_TARGET_SEC, INTRO, INTRO_CAP_SEC, NUDGE_UNDER_SEC, SUBLINE, type ProofQuestion } from "@/lib/questions";
import type { SegmentRole } from "@/lib/types";
import { newId } from "@/lib/format";
import {
  actualFacing,
  cameraLog,
  hasTorch,
  listCameras,
  openCamera,
  setTorch,
  stopStream,
  TakeRecorder,
  zoomLabel,
  zoomRange,
  zoomStops,
  zoomTo,
  type DeviceType,
  type Facing,
  type Take,
  type ZoomRange,
} from "@/lib/client/media";
import { ACCENT_TEXT, type Accent } from "@/lib/client/proofcard";
import { Segments, Stage } from "./Stage";
import { useWide } from "./useWide";

type Mode = "opening" | "ready" | "recording" | "review";

export type RecordedTake = Take & { id: string; role: SegmentRole; index: number; questionId: string | null; prompt: string; fit: boolean; aspect: number; zoom: number };

const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const pad = (n: number) => String(n).padStart(2, "0");

// Camera controls look like the iPhone Camera app: system font, round glass buttons, white shutter ring.
const IOS: CSSProperties = { fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", system-ui, sans-serif' };
const DIGITAL_ZOOM: ZoomRange = { min: 1, max: 3, step: 0.1, value: 1 };
const ROUND = "flex h-11 w-11 items-center justify-center rounded-full bg-prussian/35 text-white backdrop-blur-md transition active:scale-95 active:bg-white/25 disabled:opacity-35";

export default function Studio(props: {
  name: string;
  amount: string; // "$5,082"
  accent: Accent;
  questions: ProofQuestion[];
  device: DeviceType;
  nudge: ReactNode | null; // laptop: the phone recommendation, beside the frame
  onTake: (t: RecordedTake) => void;
  onRemove: (ids: string[]) => void;
  onSwap: (index: number) => void;
  onDenied: (reason: "denied" | "unsupported" | "error") => void;
  onUpload: () => void;
  onExit: () => void;
  onDone: () => void; // called inside the last tap, so the parent can unlock audio
}) {
  const { questions, onTake, onRemove, onDenied, onDone } = props;
  const wide = useWide();
  const liveRef = useRef<HTMLVideoElement>(null);
  const fillRef = useRef<HTMLVideoElement>(null); // blurred copy behind the picture in Full frame
  const reviewRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<TakeRecorder | null>(null);
  const startedAt = useRef(0);

  const [mode, setMode] = useState<Mode>("opening");
  const [stage, setStage] = useState(0); // 0 = intro, 1-5 = questions
  const [elapsed, setElapsed] = useState(0);
  const [review, setReview] = useState<{ id: string; url: string; sec: number; fit: boolean; zoom: number } | null>(null);
  const [facing, setFacing] = useState<Facing>("user"); // the camera asked for
  const [shown, setShown] = useState<Facing>("user"); // the camera actually live: front is mirrored, back isn't
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [noBack, setNoBack] = useState(false); // the phone refused a back camera: hide Flip
  const [camId, setCamId] = useState<string | undefined>(undefined); // laptop: which webcam
  const laptop = props.device === "laptop";
  // Full frame = the whole camera picture, nothing cut. Default on phones; laptops default to the 9:16 crop.
  const [fit, setFit] = useState(props.device === "phone");
  const [zoom, setZoom] = useState<ZoomRange | null>(null);
  // No hardware zoom (most iPhones in Safari): zoom digitally. The preview scales and the export crops the same.
  const [digital, setDigital] = useState(false);
  const [muted, setMuted] = useState(false); // review playback, when the browser won't autoplay sound
  // iPhone-style extras. Each one only shows where the phone supports it.
  const [grid, setGrid] = useState(false);
  const [timerOn, setTimerOn] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [torch, setTorchCap] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [screenLight, setScreenLight] = useState(false);
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  // ?camdebug=1: what the camera actually delivered, for checking a phone without dev tools.
  const [camDebug, setCamDebug] = useState<string[] | null>(null);

  const total = questions.length;
  const clips = total + 1;
  const q = stage > 0 ? questions[stage - 1] : null;
  const cap = stage === 0 ? INTRO_CAP_SEC : ANSWER_CAP_SEC;
  const target = stage === 0 ? 8 : ANSWER_TARGET_SEC;

  // One camera for the whole session; reopened only to flip front/back (phone) or switch webcams (laptop).
  useEffect(() => {
    let cancelled = false;
    openCamera(props.device, facing, laptop ? camId : undefined)
      .then((stream) => {
        if (cancelled) return stopStream(stream);
        streamRef.current = stream;
        setShown(laptop ? "user" : actualFacing(stream));
        void listCameras().then((list) => !cancelled && setCams(list));
        for (const v of [liveRef.current, fillRef.current]) {
          if (!v) continue;
          v.srcObject = stream;
          void v.play().catch(() => undefined);
        }
        const hw = zoomRange(stream);
        setZoom(hw ?? DIGITAL_ZOOM);
        setDigital(!hw);
        setTorchCap(hasTorch(stream));
        setTorchOn(false);
        if (new URLSearchParams(location.search).has("camdebug")) {
          const t = stream.getVideoTracks()[0];
          const caps = (t?.getCapabilities?.() ?? {}) as { width?: { max?: number }; height?: { max?: number }; zoom?: { min: number; max: number } };
          const show = () => {
            const v = liveRef.current;
            setCamDebug([
              navigator.userAgent.replace(/^Mozilla\/5\.0 /, "").slice(0, 120),
              `${facing} · ${t?.label ?? "?"}`,
              ...cameraLog.tries.map((x) => `${x.kept ? "✓" : "·"} ask ${x.ask} → reported ${x.reported}, drawn ${x.drawn}`),
              `live video ${v?.videoWidth ?? 0}x${v?.videoHeight ?? 0}`,
              `max ${caps.width?.max ?? "?"}x${caps.height?.max ?? "?"} · zoom ${caps.zoom ? `${caps.zoom.min}-${caps.zoom.max}` : "none"}`,
            ]);
          };
          setTimeout(show, 800);
        }
        setMode((m) => (m === "opening" ? "ready" : m));
      })
      .catch((e: DOMException) => {
        if (cancelled) return;
        if (facing === "environment") {
          setNoBack(true); // no back camera: stay on the front one and stop offering Flip
          return setFacing("user");
        }
        if (camId) return setCamId(undefined); // that webcam went away: back to the default one
        onDenied(e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : e?.name === "NotFoundError" ? "unsupported" : "error");
      });
    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
    };
  }, [onDenied, props.device, laptop, facing, camId]);

  // Free the review clip's URL when it's replaced or the studio closes.
  useEffect(() => () => {
    if (review) URL.revokeObjectURL(review.url);
  }, [review]);

  // Watch it back with sound if the browser allows, muted otherwise.
  useEffect(() => {
    const v = reviewRef.current;
    if (!review || !v) return;
    v.muted = false;
    v.play().then(
      () => setMuted(false),
      () => {
        v.muted = true;
        setMuted(true);
        void v.play().catch(() => undefined);
      },
    );
  }, [review]);

  const stop = useCallback(async () => {
    const rec = recRef.current;
    if (!rec || !rec.recording) return;
    const take = await rec.stop();
    const id = newId("take");
    const v = liveRef.current;
    const aspect = v?.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 9 / 16;
    const dz = digital && zoom ? zoom.value : 1;
    onTake({ ...take, id, role: stage === 0 ? "intro" : "answer", index: stage, questionId: q?.id ?? null, prompt: q ? q.text : INTRO.text, fit, aspect, zoom: dz });
    setReview({ id, url: URL.createObjectURL(take.blob), sec: take.durationSec, fit, zoom: dz });
    setMode("review");
  }, [stage, q, onTake, fit, digital, zoom]);

  // Timer + auto-stop at the cap.
  useEffect(() => {
    if (mode !== "recording") return;
    const id = setInterval(() => {
      const s = (performance.now() - startedAt.current) / 1000;
      setElapsed(s);
      if (s >= cap) void stop();
    }, 200);
    return () => clearInterval(id);
  }, [mode, cap, stop]);

  const start = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel(); // the read-aloud voice must not be in the clip
    const rec = new TakeRecorder(stream);
    try {
      rec.start();
    } catch {
      onDenied("unsupported");
      return;
    }
    recRef.current = rec;
    startedAt.current = performance.now();
    setElapsed(0);
    setMode("recording");
  }, [onDenied]);

  // 3-second self-timer, for a propped-up phone. Tapping the shutter again cancels it.
  useEffect(() => {
    if (countdown <= 0) return;
    const id = setTimeout(() => {
      if (countdown === 1) {
        setCountdown(0);
        start();
      } else setCountdown(countdown - 1);
    }, 1000);
    return () => clearTimeout(id);
  }, [countdown, start]);

  const shutter = () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel(); // read-aloud stops at the tap, timer or not
    if (countdown > 0) return setCountdown(0);
    if (timerOn) return setCountdown(3);
    start();
  };

  const pickZoom = (value: number) => {
    if (!zoom) return;
    setZoom({ ...zoom, value });
    if (!digital) void zoomTo(streamRef.current, value);
  };

  // Pinch the frame to zoom, like the Camera app.
  const dist = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  const onTouchStart = (e: TouchEvent) => {
    // Digital zoom is baked in per clip, so it's set before recording, not during.
    if (e.touches.length === 2 && zoom && !(digital && mode === "recording")) pinch.current = { dist: dist(e), zoom: zoom.value };
  };
  const onTouchMove = (e: TouchEvent) => {
    const p = pinch.current;
    if (!p || !zoom || e.touches.length !== 2) return;
    const raw = p.zoom * (dist(e) / p.dist);
    // Pinching out past the widest zoom in Fill switches to Full frame: the whole picture, nothing cut.
    if (raw < zoom.min * 0.85 && !fit) {
      setFit(true);
      pinch.current = { dist: dist(e), zoom: zoom.min };
    }
    const z = Math.round(Math.min(zoom.max, Math.max(zoom.min, raw)) * 10) / 10;
    if (z !== zoom.value) pickZoom(z);
  };

  // Flash: the real torch where a back camera has one, otherwise a white "ring light" around the frame on the front camera.
  const lightKind: "torch" | "screen" | null = torch ? "torch" : shown === "user" ? "screen" : null;
  const lightOn = lightKind === "torch" ? torchOn : screenLight;
  const toggleLight = () => {
    if (lightKind === "torch") void setTorch(streamRef.current, !torchOn).then((ok) => ok && setTorchOn(!torchOn));
    else if (lightKind === "screen") setScreenLight(!screenLight);
  };
  // Phone: Flip swaps front and back cameras. Laptop: only shows with a second webcam, and steps through them.
  const canSwitch = laptop ? cams.length > 1 : !noBack && cams.length !== 1;
  const switchCamera = () => {
    setMode("opening"); // no recording until the other camera is live
    setScreenLight(false);
    if (!laptop) return setFacing((f) => (f === "user" ? "environment" : "user"));
    const live = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
    const at = cams.findIndex((c) => c.deviceId === (camId ?? live));
    setCamId(cams[(at + 1) % cams.length]?.deviceId);
  };
  const stops = zoomStops(zoom);
  const liveZoom = digital && zoom ? zoom.value : 1;
  const live = mode === "ready" || mode === "recording";

  const retake = () => {
    if (review) onRemove([review.id]);
    setReview(null);
    setMode("ready");
  };

  const keep = () => {
    setReview(null);
    if (stage < total) {
      setStage(stage + 1);
      setMode("ready");
    } else onDone();
  };

  const label = stage === 0 ? `Clip 1 of ${clips} · Intro` : `Clip ${stage + 1} of ${clips} · Question ${stage}`;
  const done = stage + (mode === "review" ? 1 : 0);
  const short = !!q && !!review && review.sec < NUDGE_UNDER_SEC;

  const top = (
    <>
      <Segments total={clips} done={done} at={stage} />
      <div className="mt-2 flex h-7 items-center justify-between">
        <Eyebrow>{label}</Eyebrow>
        {mode === "ready" && (
          <button type="button" className="micro text-white/50" onClick={props.onExit}>
            Exit
          </button>
        )}
      </div>
    </>
  );

  const aside = (
    <div className="rise">
      <Wordmark className="h-8" />
      <Eyebrow className="mt-10">Proof of work</Eyebrow>
      <p className="impact mt-2 text-[64px] leading-none text-petal" data-testid="clip-count">
        Clip {stage + 1}
        <span className="text-white/30"> / {clips}</span>
      </p>
      <Segments total={clips} done={done} at={stage} />
      <ol className="mt-6 flex flex-col gap-3">
        {[INTRO.text, ...questions.map((x) => x.text)].map((t, i) => (
          <li key={i} className={`flex gap-3 text-[16px] leading-snug ${i === stage ? "text-white" : i < stage ? "text-white/35 line-through decoration-petal/50" : "text-white/45"}`}>
            <span className="impact w-6 shrink-0 text-petal/70">{pad(i)}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      {mode === "ready" && (
        <button type="button" className="micro mt-8 text-white/45 underline underline-offset-4" onClick={props.onExit}>
          Exit and start over
        </button>
      )}
    </div>
  );

  const side = props.nudge ?? (
    <div className="rise text-white/60">
      <Eyebrow>How it works</Eyebrow>
      <p className="mt-3 text-[17px] leading-snug">One clip per question. Watch it back, then keep it or retake it.</p>
      <p className="mt-3 text-[17px] leading-snug">What you see in the frame is exactly what goes in the video.</p>
    </div>
  );

  return (
    <Stage top={top} aside={aside} side={wide ? side : undefined} below={!wide && props.nudge ? props.nudge : undefined}>
      {/* Live camera. Fill = object-cover, the export's center crop. Full frame = object-contain over a blurred
          fill, the export's fitDraw. The front camera is mirrored like a selfie; the export isn't. */}
      <video
        ref={fillRef}
        className={`absolute inset-0 h-full w-full object-cover blur-[3.3cqw] brightness-[0.55] ${shown === "user" ? "-scale-x-110 scale-y-110" : "scale-110"} ${fit ? "" : "invisible"}`}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
      />
      <video
        ref={liveRef}
        className={`absolute inset-0 h-full w-full ${fit ? "object-contain" : "object-cover"}`}
        style={{ transform: `scale(${(shown === "user" ? -1 : 1) * liveZoom}, ${liveZoom})` }}
        playsInline
        muted
        autoPlay
        data-testid="live"
      />

      {/* Pinch target, white ring light, rule-of-thirds grid: all over the live picture only. */}
      {live && <div className="absolute inset-0 touch-none" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={() => (pinch.current = null)} />}
      {live && screenLight && <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_5cqw_rgba(255,255,255,0.96)]" aria-hidden="true" />}
      {live && grid && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
          <span className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
          <span className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
          <span className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
        </div>
      )}

      {mode === "opening" && (
        <div className="absolute inset-0 flex items-center justify-center bg-prussian/70">
          <p className="italic-sub text-white/70">Opening the camera…</p>
        </div>
      )}

      {mode === "ready" && (
        <div className={`absolute inset-0 flex flex-col px-[7cqw] pb-[6cqw] pt-[17cqw] transition-colors ${countdown > 0 ? "bg-prussian/15" : "bg-prussian/55"} touch-none`}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={() => (pinch.current = null)}
          data-testid="prompt"
        >
          {countdown > 0 ? null : (
            <>
              {/* Small label on top, then the question itself, highlighted so it reads over any background. */}
              <p className="impact text-[clamp(14px,4.2cqw,20px)] leading-none tracking-[0.06em] text-petal/85">
                {q ? `Question ${pad(stage)} / ${pad(total)}` : "Let’s begin"}
              </p>
              <div className="mt-[3cqw] flex items-start justify-between gap-[3cqw]">
                <h2 className="heading text-[clamp(30px,10.5cqw,54px)] leading-[1.06]" data-testid="cue">
                  <span className="bg-petal px-[1.6cqw] text-prussian [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">{q ? q.text : INTRO.text}</span>
                </h2>
                {/* Reads the question out loud. Off while recording, so the voice never ends up in the clip. */}
                <ReadAloud className="mt-1" disabled={mode !== "ready"} text={q ? `${q.text} ${q.cue}` : `${INTRO.text} ${INTRO.cue}`} />
              </div>
              <p className="italic-sub mt-[3cqw] self-start bg-prussian/80 px-[2.4cqw] py-[1.2cqw] text-[clamp(16px,4.6cqw,21px)] leading-snug text-white">{q ? q.cue : INTRO.cue}</p>
              {q && stage === 1 && <p className="micro mt-[2cqw] text-white/70">{SUBLINE}</p>}
              {q && (
                <button type="button" onClick={() => props.onSwap(stage - 1)} className="heading mt-[4cqw] self-start border-b border-petal pb-0.5 text-[16px] tracking-[0.1em] text-white" data-testid="swap">
                  Swap this question
                </button>
              )}
            </>
          )}
          <div className="mt-auto flex flex-col items-center">
            {stops.length > 1 && (
              <div className="mb-[3cqw] flex items-center gap-1 rounded-full bg-prussian/45 p-1 backdrop-blur-md" style={IOS} role="group" aria-label="Camera zoom" data-testid="zoom">
                {stops.map((z) => {
                  const active = !!zoom && Math.abs(zoom.value - z) < 0.05;
                  return (
                    <button
                      key={z}
                      type="button"
                      onClick={() => pickZoom(z)}
                      aria-pressed={active}
                      aria-label={`Zoom ${z}x`}
                      className={`flex h-9 min-w-9 items-center justify-center rounded-full px-1.5 text-[13px] font-semibold tabular-nums transition ${active ? "bg-white/15 text-petal" : "text-white"}`}
                    >
                      {zoomLabel(z, active)}
                    </button>
                  );
                })}
              </div>
            )}
            <p className="mb-[3cqw] text-[13px] font-medium text-white/75" style={IOS}>
              {/* Same words on a phone and a laptop: "hit" works for a tap or a click. Pinch still works, it just isn't announced. */}
              {countdown > 0 ? "Hit it again to cancel" : `Hit record · about ${target}s`}
            </p>
            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center" style={IOS}>
              {canSwitch ? (
              <button
                type="button"
                className="flex flex-col items-center gap-1 justify-self-start text-[11px] font-medium text-white/80 disabled:opacity-35"
                disabled={countdown > 0}
                onClick={switchCamera}
                aria-label="Flip camera"
                data-testid="flip"
              >
                <span className={ROUND}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 11a8 8 0 0 0-14.5-4.6M4 13a8 8 0 0 0 14.5 4.6" />
                    <path d="M5 3v4h4M19 21v-4h-4" />
                  </svg>
                </span>
                Flip
              </button>
              ) : (
                <span />
              )}
              <RecordButton recording={false} counting={countdown > 0} ring={0} onClick={shutter} />
              <button
                type="button"
                className={`flex flex-col items-center gap-1 justify-self-end text-[11px] font-medium ${fit ? "text-petal" : "text-white/80"}`}
                onClick={() => setFit((f) => !f)}
                aria-pressed={fit}
                data-testid="fit"
              >
                <span className={`${ROUND} ${fit ? "!text-petal" : ""}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {fit ? <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /> : <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5M9 9l-4-4M15 9l4-4M9 15l-4 4M15 15l4 4" />}
                  </svg>
                </span>
                {fit ? "Full frame" : "Fill"}
              </button>
            </div>
            {stage === 0 && countdown === 0 && (
              <button
                type="button"
                className="heading mt-[3cqw] border border-petal bg-prussian/90 px-6 py-2 text-[18px] tracking-[0.12em] text-white transition active:scale-95"
                onClick={props.onUpload}
                data-testid="upload-instead"
              >
                Upload a video instead
              </button>
            )}
          </div>
        </div>
      )}

      {mode === "recording" && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-prussian/75 to-transparent px-[6cqw] pb-[10cqw] pt-[17cqw]">
            <p className="heading text-[clamp(17px,5.4cqw,26px)] leading-tight text-white/85">{q ? q.text : INTRO.text}</p>
          </div>
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center bg-gradient-to-t from-prussian/70 to-transparent pb-[6cqw] pt-[12cqw]">
            <p className="mb-[3cqw] text-[13px] font-medium text-white/75" style={IOS}>
              Aim for about {target}s · stops at {mm(cap)}
            </p>
            <RecordButton recording ring={Math.min(1, elapsed / cap)} onClick={() => void stop()} />
          </div>
        </>
      )}

      {live && (
        <div className="absolute inset-x-[4cqw] top-[3.5cqw] flex items-center justify-between" style={IOS}>
          <div className="w-[30%]">
            {lightKind && (
              <button type="button" className={`${ROUND} ${lightOn ? "!text-petal" : ""}`} onClick={toggleLight} aria-pressed={lightOn} aria-label={lightKind === "torch" ? "Flash" : "Front light"} data-testid="light">
                <svg width="20" height="20" viewBox="0 0 24 24" fill={lightOn ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                  <path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12z" />
                  {!lightOn && <path d="M3 3l18 18" strokeLinecap="round" />}
                </svg>
              </button>
            )}
          </div>
          {mode === "recording" ? (
            <span className="rounded-full bg-petal px-3 py-1 text-[15px] font-semibold tabular-nums text-prussian" data-testid="timer">
              {mm(elapsed)}
            </span>
          ) : (
            <span />
          )}
          <div className="flex w-[30%] justify-end gap-2">
            {mode === "ready" && (
              <button
                type="button"
                className={`${ROUND} ${timerOn ? "!text-petal" : ""}`}
                onClick={() => setTimerOn(!timerOn)}
                disabled={countdown > 0}
                aria-pressed={timerOn}
                aria-label="3 second timer"
                data-testid="self-timer"
              >
                {timerOn ? (
                  <span className="text-[13px] font-bold">3s</span>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="13" r="8" />
                    <path d="M12 13V9M9.5 2.5h5" />
                  </svg>
                )}
              </button>
            )}
            <button type="button" className={`${ROUND} ${grid ? "!text-petal" : ""}`} onClick={() => setGrid(!grid)} aria-pressed={grid} aria-label="Grid" data-testid="grid">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {camDebug && (
        <pre className="pointer-events-none absolute inset-x-[3cqw] bottom-[46cqw] z-10 whitespace-pre-wrap break-all bg-prussian/75 p-2 font-mono text-[10px] leading-snug text-lime-300" data-testid="camdebug">
          {camDebug.join("\n")}
          {`\nframe ${fit ? "Full frame" : "Fill"} · zoom ${digital ? "digital" : "camera"} ${zoom?.value ?? 1}x`}
        </pre>
      )}

      {countdown > 0 && (
        <span
          key={countdown}
          className="count-pop pointer-events-none absolute inset-0 flex items-center justify-center text-[38cqw] font-extralight leading-none tabular-nums text-white drop-shadow-[0_2px_16px_rgba(1,28,58,0.45)]"
          style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", system-ui, sans-serif' }}
          aria-live="assertive"
          data-testid="countdown"
        >
          {countdown}
        </span>
      )}

      {mode === "review" && review && (
        <div className="absolute inset-0 bg-prussian" data-testid="review">
          {/* The clip as it'll appear in the video: unmirrored, same crop, amount band on top. */}
          {review.fit && (
            <video key={`${review.url}-fill`} src={review.url} className="absolute inset-0 h-full w-full scale-110 object-cover blur-[3.3cqw] brightness-[0.55]" playsInline loop muted autoPlay aria-hidden="true" />
          )}
          <video
            ref={reviewRef}
            key={review.url}
            src={review.url}
            className={`absolute inset-0 h-full w-full ${review.fit ? "object-contain" : "object-cover"}`}
            style={review.zoom !== 1 ? { transform: `scale(${review.zoom})` } : undefined}
            playsInline
            loop
            onClick={(e) => {
              const v = e.currentTarget;
              v.muted = false;
              setMuted(false);
              void v.play().catch(() => undefined);
            }}
            data-testid="review-video"
          />
          <BandPreview name={props.name} amount={props.amount} accent={props.accent} />
          {muted && <p className="micro pointer-events-none absolute right-[4cqw] top-[46cqw] bg-prussian/60 px-2 py-1 text-white/80">Tap for sound</p>}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-prussian/90 via-prussian/60 to-transparent px-[6cqw] pb-[6cqw] pt-[16cqw]">
            <p className="micro text-white/65">
              Watch it back · {Math.round(review.sec)}s
            </p>
            {short && q && (
              <p className="italic-sub mt-1 text-[clamp(15px,4.4cqw,19px)] leading-snug text-petal" data-testid="short-tip">
                Short one. Go a level deeper: {q.nudge}
              </p>
            )}
            <div className="mt-[3cqw] grid grid-cols-2 gap-[2.5cqw]">
              <Btn variant="ghost" onClick={retake} data-testid="retake">
                Retake
              </Btn>
              <Btn onClick={keep} data-testid="keep">
                {stage < total ? "Keep · Next" : "Keep · Finish"}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </Stage>
  );
}

function RecordButton({ recording, counting = false, ring, onClick }: { recording: boolean; counting?: boolean; ring: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={recording ? "Stop recording" : counting ? "Cancel timer" : "Start recording"}
      data-testid="record"
      onClick={onClick}
      className="relative flex h-[clamp(76px,22cqw,96px)] w-[clamp(76px,22cqw,96px)] items-center justify-center rounded-full"
    >
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" fill="none" stroke="#ffffff" strokeWidth="5" />
        {recording && <circle cx="50" cy="50" r="46" fill="none" stroke="#E5D3C7" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${ring * 289} 289`} />}
      </svg>
      <span className={`bg-petal transition-all duration-200 ${recording ? "h-[34%] w-[34%] rounded-[18%]" : "h-[78%] w-[78%] rounded-full"}`} />
    </button>
  );
}

/** The export's top band (wordmark, amount, name), scaled to the frame. Sizes are the render's 1080-wide units / 10.8. */
export function BandPreview({ name, amount, accent }: { name: string; amount: string; accent: Accent }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 h-[43.5cqw]"
      style={{ background: "linear-gradient(rgba(1,28,58,0.88), rgba(1,28,58,0.45) 60%, rgba(1,28,58,0))" }}
      aria-hidden="true"
      data-testid="band"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/wordmark-petal.png" alt="" className="absolute left-1/2 top-[5.9cqw] w-[35.2cqw] -translate-x-1/2 brightness-110" />
      <p className="impact absolute inset-x-0 top-[17.6cqw] text-center text-[16.3cqw] leading-none" style={{ color: ACCENT_TEXT[accent], textShadow: "0 0.55cqw 1.9cqw rgba(1,28,58,0.55)" }}>
        {amount}
      </p>
      <p className="absolute inset-x-0 top-[34.4cqw] text-center text-[4.1cqw] font-bold italic leading-none text-cream" style={{ fontFamily: "var(--font-garamond)" }}>
        {name}
      </p>
    </div>
  );
}
