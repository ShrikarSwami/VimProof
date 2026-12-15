"use client";
// Recording, one clip per question, inside the 9:16 frame: prompt -> record -> watch it back -> keep or retake.
// Intro (15s cap) then 5 questions (45s cap). The camera opens once for all six.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Btn, Eyebrow, Wordmark } from "@/components/ui";
import { ANSWER_CAP_SEC, ANSWER_TARGET_SEC, INTRO, INTRO_CAP_SEC, NUDGE_UNDER_SEC, SUBLINE, type ProofQuestion } from "@/lib/questions";
import type { SegmentRole } from "@/lib/types";
import { newId } from "@/lib/format";
import { openCamera, stopStream, TakeRecorder, zoomRange, zoomTo, type DeviceType, type Facing, type Take, type ZoomRange } from "@/lib/client/media";
import { ACCENT_TEXT, type Accent } from "@/lib/client/proofcard";
import { Segments, Stage } from "./Stage";
import { useWide } from "./useWide";

type Mode = "opening" | "ready" | "recording" | "review";

export type RecordedTake = Take & { id: string; role: SegmentRole; index: number; questionId: string | null; prompt: string; fit: boolean; aspect: number };

const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const pad = (n: number) => String(n).padStart(2, "0");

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
  const [review, setReview] = useState<{ id: string; url: string; sec: number; fit: boolean } | null>(null);
  const [facing, setFacing] = useState<Facing>("user");
  // Full frame = the whole camera picture, nothing cut. Default on phones; laptops default to the 9:16 crop.
  const [fit, setFit] = useState(props.device === "phone");
  const [zoom, setZoom] = useState<ZoomRange | null>(null);
  const [muted, setMuted] = useState(false); // review playback, when the browser won't autoplay sound

  const total = questions.length;
  const clips = total + 1;
  const q = stage > 0 ? questions[stage - 1] : null;
  const cap = stage === 0 ? INTRO_CAP_SEC : ANSWER_CAP_SEC;
  const target = stage === 0 ? 8 : ANSWER_TARGET_SEC;
  const first = props.name.split(" ")[0] || "Shrikar";

  // One camera for the whole session; reopened only to flip front/back.
  useEffect(() => {
    let cancelled = false;
    openCamera(props.device, facing)
      .then((stream) => {
        if (cancelled) return stopStream(stream);
        streamRef.current = stream;
        for (const v of [liveRef.current, fillRef.current]) {
          if (!v) continue;
          v.srcObject = stream;
          void v.play().catch(() => undefined);
        }
        setZoom(zoomRange(stream));
        setMode((m) => (m === "opening" ? "ready" : m));
      })
      .catch((e: DOMException) => {
        if (cancelled) return;
        if (facing === "environment") return setFacing("user"); // no back camera: stay on the front one
        onDenied(e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : e?.name === "NotFoundError" ? "unsupported" : "error");
      });
    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
    };
  }, [onDenied, props.device, facing]);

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
    onTake({ ...take, id, role: stage === 0 ? "intro" : "answer", index: stage, questionId: q?.id ?? null, prompt: q ? q.text : INTRO.text, fit, aspect });
    setReview({ id, url: URL.createObjectURL(take.blob), sec: take.durationSec, fit });
    setMode("review");
  }, [stage, q, onTake, fit]);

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

  const start = () => {
    const stream = streamRef.current;
    if (!stream) return;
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
  };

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
        className={`absolute inset-0 h-full w-full object-cover blur-[3.3cqw] brightness-[0.55] ${facing === "user" ? "-scale-x-110 scale-y-110" : "scale-110"} ${fit ? "" : "invisible"}`}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
      />
      <video
        ref={liveRef}
        className={`absolute inset-0 h-full w-full ${facing === "user" ? "-scale-x-100" : ""} ${fit ? "object-contain" : "object-cover"}`}
        playsInline
        muted
        autoPlay
        data-testid="live"
      />

      {mode === "opening" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70">
          <p className="italic-sub text-white/70">Opening the camera…</p>
        </div>
      )}

      {mode === "ready" && (
        <div className="absolute inset-0 flex flex-col bg-black/55 px-[7cqw] pb-[6cqw] pt-[9cqw]" data-testid="prompt">
          {q ? (
            <>
              <p className="impact text-[clamp(18px,6cqw,30px)] leading-none text-petal/80">
                Question {pad(stage)} / {pad(total)}
              </p>
              <h2 className="heading mt-[3cqw] text-[clamp(26px,9cqw,46px)] leading-[0.98] text-white" data-testid="cue">
                {q.text}
              </h2>
              <p className="italic-sub mt-[3cqw] text-[clamp(16px,4.6cqw,21px)] text-petal">{q.cue}</p>
              {stage === 1 && <p className="micro mt-[2cqw] text-white/55">{SUBLINE}</p>}
              <button type="button" onClick={() => props.onSwap(stage - 1)} className="micro mt-[4cqw] self-start text-white/60 underline underline-offset-4" data-testid="swap">
                Swap this question
              </button>
            </>
          ) : (
            <>
              <h1 className="heading text-[clamp(44px,17cqw,84px)] leading-[0.9] text-white">Let&rsquo;s begin!</h1>
              <h2 className="heading mt-[4cqw] text-[clamp(24px,8cqw,40px)] leading-none text-white" data-testid="cue">
                {INTRO.text}
              </h2>
              <p className="italic-sub mt-[2cqw] text-[clamp(16px,4.8cqw,22px)] text-petal">{INTRO.cue}</p>
              <p className="italic-sub mt-[3cqw] text-[clamp(14px,4.2cqw,19px)] text-white/60">
                Like: &ldquo;Hey, I&rsquo;m {first}. I&rsquo;ve been at Valon Marqs for 2 days.&rdquo;
              </p>
            </>
          )}
          <div className="mt-auto flex flex-col items-center">
            {zoom && (
              <label className="micro mb-[3cqw] flex w-[62%] items-center gap-3 text-white/70">
                <span>Zoom</span>
                <input
                  type="range"
                  min={zoom.min}
                  max={zoom.max}
                  step={zoom.step}
                  value={zoom.value}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    setZoom({ ...zoom, value });
                    void zoomTo(streamRef.current, value);
                  }}
                  className="flex-1 accent-[#E5D3C7]"
                  aria-label="Camera zoom"
                  data-testid="zoom"
                />
                <span className="w-9 text-right">{zoom.value.toFixed(1)}x</span>
              </label>
            )}
            <p className="micro mb-[3cqw] text-white/70">Tap to record · about {target}s</p>
            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center">
              <button
                type="button"
                className="micro justify-self-start border border-white/30 bg-black/40 px-[3cqw] py-[2cqw] text-white"
                onClick={() => {
                  setMode("opening"); // no recording until the other camera is live
                  setFacing((f) => (f === "user" ? "environment" : "user"));
                }}
                aria-label="Flip camera"
                data-testid="flip"
              >
                Flip
              </button>
              <RecordButton recording={false} ring={0} onClick={start} />
              <button
                type="button"
                className={`micro justify-self-end border px-[3cqw] py-[2cqw] ${fit ? "border-petal bg-petal text-prussian" : "border-white/30 bg-black/40 text-white"}`}
                onClick={() => setFit((f) => !f)}
                aria-pressed={fit}
                data-testid="fit"
              >
                {fit ? "Full frame" : "Fill"}
              </button>
            </div>
            {stage === 0 && (
              <button type="button" className="micro mt-[3cqw] text-white/50 underline underline-offset-4" onClick={props.onUpload}>
                Upload a video instead
              </button>
            )}
          </div>
        </div>
      )}

      {mode === "recording" && (
        <>
          <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/75 to-transparent px-[6cqw] pb-[10cqw] pt-[5cqw]">
            <p className="micro flex items-center gap-2 text-white" data-testid="timer">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-proof-red" /> REC {mm(elapsed)}
              <span className="text-white/45">/ {mm(cap)}</span>
            </p>
            <p className="heading mt-[2cqw] text-[clamp(17px,5.4cqw,26px)] leading-tight text-white/85">{q ? q.text : INTRO.text}</p>
          </div>
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center bg-gradient-to-t from-black/70 to-transparent pb-[6cqw] pt-[12cqw]">
            <p className="micro mb-[3cqw] text-white/70">Aim for ~{target}s · tap to stop</p>
            <RecordButton recording ring={Math.min(1, elapsed / cap)} onClick={() => void stop()} />
          </div>
        </>
      )}

      {mode === "review" && review && (
        <div className="absolute inset-0 bg-pitch" data-testid="review">
          {/* The clip as it'll appear in the video: unmirrored, same crop, amount band on top. */}
          {review.fit && (
            <video key={`${review.url}-fill`} src={review.url} className="absolute inset-0 h-full w-full scale-110 object-cover blur-[3.3cqw] brightness-[0.55]" playsInline loop muted autoPlay aria-hidden="true" />
          )}
          <video
            ref={reviewRef}
            key={review.url}
            src={review.url}
            className={`absolute inset-0 h-full w-full ${review.fit ? "object-contain" : "object-cover"}`}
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
          {muted && <p className="micro pointer-events-none absolute right-[4cqw] top-[46cqw] bg-black/60 px-2 py-1 text-white/80">Tap for sound</p>}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-[6cqw] pb-[6cqw] pt-[16cqw]">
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

function RecordButton({ recording, ring, onClick }: { recording: boolean; ring: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={recording ? "Stop recording" : "Start recording"}
      data-testid="record"
      onClick={onClick}
      className="relative flex h-[clamp(76px,22cqw,96px)] w-[clamp(76px,22cqw,96px)] items-center justify-center rounded-full"
    >
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="4" />
        {recording && <circle cx="50" cy="50" r="46" fill="none" stroke="#E5D3C7" strokeWidth="4" strokeDasharray={`${ring * 289} 289`} />}
      </svg>
      {recording ? (
        <span className="h-[32%] w-[32%] bg-proof-red" />
      ) : (
        <>
          <span className="pulse-ring absolute inset-[9%] rounded-full border-2 border-proof-red" />
          <span className="h-[76%] w-[76%] rounded-full bg-proof-red" />
        </>
      )}
    </button>
  );
}

/** The export's top band (wordmark, amount, name), scaled to the frame. Sizes are the render's 1080-wide units / 10.8. */
export function BandPreview({ name, amount, accent }: { name: string; amount: string; accent: Accent }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 h-[43.5cqw]"
      style={{ background: "linear-gradient(rgba(23,20,17,0.88), rgba(23,20,17,0.45) 60%, rgba(23,20,17,0))" }}
      aria-hidden="true"
      data-testid="band"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/wordmark-petal.png" alt="" className="absolute left-1/2 top-[5.9cqw] w-[35.2cqw] -translate-x-1/2 brightness-110" />
      <p className="impact absolute inset-x-0 top-[17.6cqw] text-center text-[16.3cqw] leading-none" style={{ color: ACCENT_TEXT[accent], textShadow: "0 0.55cqw 1.9cqw rgba(0,0,0,0.55)" }}>
        {amount}
      </p>
      <p className="absolute inset-x-0 top-[34.4cqw] text-center text-[4.1cqw] font-bold italic leading-none text-cream" style={{ fontFamily: "var(--font-garamond)" }}>
        {name}
      </p>
    </div>
  );
}
