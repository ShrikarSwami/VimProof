"use client";
// Camera phase. Owns the stream, the recorder and the 6-stage flow:
// intro (15s cap) -> 5 questions, one clip each (45s cap, nudge once if under 8s, swap before recording).
import { useCallback, useEffect, useRef, useState } from "react";
import { Btn, Eyebrow } from "@/components/ui";
import { ANSWER_CAP_SEC, ANSWER_TARGET_SEC, INTRO, INTRO_CAP_SEC, NUDGE_UNDER_SEC, SUBLINE, type ProofQuestion } from "@/lib/questions";
import type { SegmentRole } from "@/lib/types";
import { newId } from "@/lib/format";
import { openCamera, stopStream, TakeRecorder, type DeviceType, type Take } from "@/lib/client/media";
import { LiveTranscript, speechAvailable } from "@/lib/client/speech";

type Mode = "opening" | "idle" | "recording" | "after";

export type RecordedTake = Take & { id: string; role: SegmentRole; index: number; questionId: string | null; prompt: string; liveText: string };

export default function Recorder(props: {
  name: string;
  questions: ProofQuestion[];
  useBrowserSpeech: boolean;
  device: DeviceType;
  onTake: (t: RecordedTake) => void;
  onRemove: (ids: string[]) => void;
  onSwap: (index: number) => void;
  onDenied: (reason: "denied" | "unsupported" | "error") => void;
  onDone: () => void;
}) {
  const { questions, onTake, onRemove, onSwap, onDenied, onDone } = props;
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<TakeRecorder | null>(null);
  const speechRef = useRef<LiveTranscript | null>(null);
  const startedAt = useRef(0);
  const stageTakes = useRef<Map<number, string[]>>(new Map());

  const [mode, setMode] = useState<Mode>("opening");
  const [stage, setStage] = useState(0); // 0 = intro, 1-5 = questions
  const [elapsed, setElapsed] = useState(0);
  const [lastSec, setLastSec] = useState(0);
  const [nudged, setNudged] = useState<Set<number>>(new Set());
  const [showNudge, setShowNudge] = useState(false);
  const [addingTo, setAddingTo] = useState(false);
  const laptop = props.device === "laptop";
  const [aspect, setAspect] = useState(16 / 9); // the webcam's real shape, read once it's live
  const [cropTip, setCropTip] = useState(laptop); // the one-time "sides get cut" warning

  const total = questions.length;
  const q = stage > 0 ? questions[stage - 1] : null;
  const cap = stage === 0 ? INTRO_CAP_SEC : ANSWER_CAP_SEC;
  const target = stage === 0 ? 8 : ANSWER_TARGET_SEC;

  // Open the camera once for the whole session.
  useEffect(() => {
    let cancelled = false;
    openCamera(props.device)
      .then((stream) => {
        if (cancelled) return stopStream(stream);
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          void v.play().catch(() => undefined);
        }
        setMode("idle");
      })
      .catch((e: DOMException) => {
        if (cancelled) return;
        onDenied(e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : e?.name === "NotFoundError" ? "unsupported" : "error");
      });
    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
      speechRef.current?.stop();
    };
  }, [onDenied, props.device]);

  const stop = useCallback(async () => {
    const rec = recRef.current;
    if (!rec || !rec.recording) return;
    const take = await rec.stop();
    const liveText = speechRef.current?.stop() ?? "";
    speechRef.current = null;
    const id = newId("take");
    stageTakes.current.set(stage, [...(stageTakes.current.get(stage) ?? []), id]);
    onTake({
      ...take,
      id,
      role: stage === 0 ? "intro" : "answer",
      index: stage,
      questionId: q?.id ?? null,
      prompt: addingTo && q ? q.nudge : q ? q.text : INTRO.text,
      liveText,
    });
    setLastSec(take.durationSec);
    setAddingTo(false);
    if (q && take.durationSec < NUDGE_UNDER_SEC && !nudged.has(stage)) {
      setNudged(new Set(nudged).add(stage));
      setShowNudge(true);
    } else {
      setShowNudge(false);
    }
    setMode("after");
  }, [stage, q, nudged, addingTo, onTake]);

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
    if (props.useBrowserSpeech && speechAvailable()) {
      const s = new LiveTranscript();
      s.start();
      speechRef.current = s;
    }
    startedAt.current = performance.now();
    setCropTip(false);
    setElapsed(0);
    setShowNudge(false);
    setMode("recording");
  };

  const retake = () => {
    onRemove(stageTakes.current.get(stage) ?? []);
    stageTakes.current.delete(stage);
    setShowNudge(false);
    setAddingTo(false);
    setMode("idle");
  };

  const next = () => {
    setShowNudge(false);
    if (stage < total) {
      setStage(stage + 1);
      setMode("idle");
    } else onDone();
  };

  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const ring = Math.min(1, elapsed / target);

  return (
    <div className="fixed inset-0 z-10 bg-pitch">
      {laptop ? (
        // Laptop: show the whole landscape frame, dim the sides that the 9:16 crop throws away.
        <div className="absolute inset-0 flex items-center justify-center bg-pitch">
          <div
            className="relative overflow-hidden"
            style={{ aspectRatio: String(aspect), width: `min(100vw, calc(100dvh * ${aspect.toFixed(4)}))` }}
            data-testid="laptop-frame"
          >
            <video
              ref={videoRef}
              className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
              playsInline
              muted
              autoPlay
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
              }}
            />
            {aspect > 9 / 16 + 0.01 && (
              <div
                className="pointer-events-none absolute inset-y-0 left-1/2 aspect-[9/16] h-full -translate-x-1/2 border-x-2 border-dashed border-petal/80 shadow-[0_0_0_9999px_rgba(1,8,18,0.62)]"
                data-testid="safe-zone"
                aria-hidden="true"
              >
                <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 177.8" preserveAspectRatio="none">
                  <ellipse cx="50" cy="80" rx="29" ry="38" fill="none" stroke="rgba(229,211,199,0.35)" strokeWidth="0.4" strokeDasharray="1.5 1.5" />
                </svg>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <video ref={videoRef} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" playsInline muted autoPlay />
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 177.8" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <ellipse cx="50" cy="80" rx="29" ry="38" fill="none" stroke="rgba(229,211,199,0.35)" strokeWidth="0.4" strokeDasharray="1.5 1.5" />
          </svg>
        </>
      )}

      <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 via-black/55 to-transparent px-5 pb-16 pt-[max(env(safe-area-inset-top),16px)]">
        <div className="mx-auto max-w-[480px]">
          {/* 6 segments: intro + 5 questions */}
          <div className="flex gap-1" aria-hidden="true">
            {Array.from({ length: total + 1 }, (_, i) => (
              <span key={i} className={`h-[3px] flex-1 ${i < stage || (i === stage && mode === "after") ? "bg-petal" : i === stage ? "bg-petal/50" : "bg-white/20"}`} />
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between">
            <Eyebrow>{stage === 0 ? "Clip 1 of 6 · Intro" : `Clip ${stage + 1} of 6 · Question ${stage} of ${total}`}</Eyebrow>
            {mode === "recording" && (
              <span className="micro flex items-center gap-2 text-white">
                <span className="inline-block h-2 w-2 bg-proof-red" /> {mm(elapsed)}
              </span>
            )}
          </div>
          <h2 className="heading mt-2 text-[36px] text-white" data-testid="cue">
            {addingTo && q ? q.nudge : q ? q.text : INTRO.text}
          </h2>
          {mode !== "after" && (
            <p className="italic-sub mt-1 text-[17px] text-petal">{q ? (addingTo ? "Add to what you said." : q.cue) : INTRO.cue}</p>
          )}
          {stage === 0 && mode === "idle" && <p className="italic-sub mt-2 text-[15px] text-white/55">Like: &ldquo;Hey, I&rsquo;m {props.name.split(" ")[0] || "Shrikar"}. I&rsquo;ve been at Valon Marqs for 2 days.&rdquo;</p>}
          {stage === 1 && mode === "idle" && <p className="micro mt-2 text-white/50">{SUBLINE}</p>}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-20">
        <div className="mx-auto max-w-[480px]">
          {mode === "opening" && <p className="italic-sub pb-8 text-center text-white/70">Opening the camera…</p>}

          {(mode === "idle" || mode === "recording") && (
            <div className="flex flex-col items-center pb-2">
              {cropTip && mode === "idle" && (
                <p className="micro mb-4 border border-petal/50 bg-black/60 px-3 py-2 text-center text-petal" role="note" data-testid="crop-tip">
                  Keep your face inside the lines, the sides get cut.
                </p>
              )}
              <p className="micro mb-4 text-white/60">
                {mode === "recording" ? `Aim for ~${target}s · stops at ${cap}s · tap to stop` : "Tap to record"}
              </p>
              <button
                type="button"
                aria-label={mode === "recording" ? "Stop recording" : "Start recording"}
                data-testid="record"
                onClick={mode === "recording" ? () => void stop() : start}
                className="relative flex h-[92px] w-[92px] items-center justify-center rounded-full"
              >
                <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="4" />
                  {mode === "recording" && <circle cx="50" cy="50" r="46" fill="none" stroke="#E5D3C7" strokeWidth="4" strokeDasharray={`${ring * 289} 289`} />}
                </svg>
                {mode === "recording" ? (
                  <span className="h-8 w-8 bg-proof-red" />
                ) : (
                  <>
                    <span className="pulse-ring absolute inset-2 rounded-full border-2 border-proof-red" />
                    <span className="h-[70px] w-[70px] rounded-full bg-proof-red" />
                  </>
                )}
              </button>
              {mode === "idle" && q && !addingTo && (
                <Btn variant="quiet" className="mt-2" onClick={() => onSwap(stage - 1)} data-testid="swap">
                  Swap this question
                </Btn>
              )}
            </div>
          )}

          {mode === "after" && (
            <div className="flex flex-col gap-3" data-testid="after">
              {showNudge && q ? (
                <>
                  <p className="micro text-white/60">{Math.round(lastSec)}s. Go one level deeper.</p>
                  <p className="heading text-[30px] text-petal">{q.nudge}</p>
                  <Btn
                    onClick={() => {
                      setAddingTo(true);
                      setShowNudge(false);
                      setMode("idle");
                    }}
                  >
                    Add to it
                  </Btn>
                  <div className="grid grid-cols-2 gap-3">
                    <Btn variant="ghost" onClick={retake}>
                      Retake
                    </Btn>
                    <Btn variant="ghost" onClick={next}>
                      {stage < total ? "Next" : "Finish"}
                    </Btn>
                  </div>
                </>
              ) : (
                <>
                  <p className="micro text-white/60">Got it · {Math.round(lastSec)}s</p>
                  <Btn onClick={next} spear>
                    {stage < total ? `Next · question ${stage + 1}` : "Finish"}
                  </Btn>
                  <Btn variant="ghost" onClick={retake}>
                    Retake
                  </Btn>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
