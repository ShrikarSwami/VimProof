"use client";
// Camera phase. Owns the stream, the recorder and the clip state machine:
// clip 1..4 (nudge once if short) -> optional ref follow-ups -> hook (10s cap) -> done.
import { useCallback, useEffect, useRef, useState } from "react";
import { Btn, Eyebrow } from "@/components/ui";
import { CLIP_TARGET_SEC, HOOK_MAX_SEC, HOOK_PROMPT, NUDGE_UNDER_SEC, SUBLINE, type ProofQuestion } from "@/lib/questions";
import type { SegmentRole } from "@/lib/types";
import { newId } from "@/lib/format";
import { openCamera, stopStream, TakeRecorder, type Take } from "@/lib/client/media";
import { LiveTranscript, speechAvailable } from "@/lib/client/speech";

type Stage = { role: Exclude<SegmentRole, "upload">; index: number };
type Mode = "opening" | "idle" | "recording" | "after" | "thinking" | "swap";

export type RecordedTake = Take & { id: string; role: SegmentRole; index: number; prompt: string; liveText: string };

const CLIP_HARD_CAP = 90;

export default function Recorder(props: {
  question: ProofQuestion;
  useBrowserSpeech: boolean;
  onTake: (t: RecordedTake) => void;
  onRemove: (ids: string[]) => void;
  getFollowups: () => Promise<{ swap: boolean; followups: string[] } | null>;
  onSwap: () => void;
  onDenied: (reason: "denied" | "unsupported" | "error") => void;
  onDone: () => void;
}) {
  const { question, onTake, onRemove, getFollowups, onSwap, onDenied, onDone } = props;
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<TakeRecorder | null>(null);
  const speechRef = useRef<LiveTranscript | null>(null);
  const startedAt = useRef(0);
  const stageTakes = useRef<Map<string, string[]>>(new Map());

  const [mode, setMode] = useState<Mode>("opening");
  const [stage, setStage] = useState<Stage>({ role: "clip", index: 0 });
  const [prompt, setPrompt] = useState(question.clips[0].cue);
  const [elapsed, setElapsed] = useState(0);
  const [lastSec, setLastSec] = useState(0);
  const [nudged, setNudged] = useState<Set<number>>(new Set());
  const [showNudge, setShowNudge] = useState(false);
  const [followups, setFollowups] = useState<string[]>([]);

  const key = (s: Stage) => `${s.role}:${s.index}`;

  // Open the camera once for the whole session.
  useEffect(() => {
    let cancelled = false;
    openCamera()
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
  }, [onDenied]);

  const cap = stage.role === "hook" ? HOOK_MAX_SEC : CLIP_HARD_CAP;

  const stop = useCallback(async () => {
    const rec = recRef.current;
    if (!rec || !rec.recording) return;
    const take = await rec.stop();
    const liveText = speechRef.current?.stop() ?? "";
    speechRef.current = null;
    const id = newId("take");
    const k = key(stage);
    stageTakes.current.set(k, [...(stageTakes.current.get(k) ?? []), id]);
    onTake({ ...take, id, role: stage.role, index: stage.index, prompt, liveText });
    setLastSec(take.durationSec);
    if (stage.role === "clip" && take.durationSec < NUDGE_UNDER_SEC && !nudged.has(stage.index)) {
      setNudged(new Set(nudged).add(stage.index));
      setShowNudge(true);
    } else {
      setShowNudge(false);
    }
    setMode("after");
  }, [stage, prompt, nudged, onTake]);

  // Timer + auto-stop.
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
    setElapsed(0);
    setShowNudge(false);
    setMode("recording");
  };

  const goTo = (s: Stage, p: string) => {
    setStage(s);
    setPrompt(p);
    setShowNudge(false);
    setMode("idle");
  };

  const retake = () => {
    const k = key(stage);
    onRemove(stageTakes.current.get(k) ?? []);
    stageTakes.current.delete(k);
    goTo(stage, stage.role === "clip" ? question.clips[stage.index].cue : stage.role === "hook" ? HOOK_PROMPT : followups[stage.index]);
  };

  const addToIt = () => {
    setPrompt(question.clips[stage.index].nudge);
    setShowNudge(false);
    setMode("idle");
  };

  const toHook = () => goTo({ role: "hook", index: 0 }, HOOK_PROMPT);

  const finishClips = async () => {
    setMode("thinking");
    const out = await getFollowups().catch(() => null);
    if (out?.swap) {
      setMode("swap");
      return;
    }
    if (out && out.followups.length) {
      setFollowups(out.followups);
      goTo({ role: "followup", index: 0 }, out.followups[0]);
      return;
    }
    toHook();
  };

  const next = () => {
    if (stage.role === "clip") {
      if (stage.index < 3) goTo({ role: "clip", index: stage.index + 1 }, question.clips[stage.index + 1].cue);
      else void finishClips();
    } else if (stage.role === "followup") {
      if (stage.index + 1 < followups.length) goTo({ role: "followup", index: stage.index + 1 }, followups[stage.index + 1]);
      else toHook();
    } else {
      onDone();
    }
  };

  const stepLabel =
    stage.role === "clip" ? `Clip ${stage.index + 1} of 4` : stage.role === "followup" ? `The ref asks · ${stage.index + 1} of ${followups.length}` : "Last one · the hook";
  const target = stage.role === "hook" ? HOOK_MAX_SEC : CLIP_TARGET_SEC;
  const ring = Math.min(1, elapsed / target);
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  return (
    <div className="fixed inset-0 z-10 bg-pitch">
      <video ref={videoRef} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" playsInline muted autoPlay />
      {/* Face guide */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 177.8" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <ellipse cx="50" cy="80" rx="29" ry="38" fill="none" stroke="rgba(229,211,199,0.35)" strokeWidth="0.4" strokeDasharray="1.5 1.5" />
      </svg>

      <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 via-black/55 to-transparent px-5 pb-16 pt-[max(env(safe-area-inset-top),16px)]">
        <div className="mx-auto max-w-[480px]">
          <div className="flex items-center justify-between">
            <Eyebrow>{stepLabel}</Eyebrow>
            {mode === "recording" && (
              <span className="micro flex items-center gap-2 text-white">
                <span className="inline-block h-2 w-2 bg-proof-red" /> {mm(elapsed)}
              </span>
            )}
          </div>
          <p className="italic-sub mt-2 text-[15px] text-white/60">{question.text}</p>
          <h2 className="heading mt-2 text-[38px] text-white" data-testid="cue">
            {prompt}
          </h2>
          {stage.role === "clip" && stage.index === 0 && mode === "idle" && <p className="italic-sub mt-1 text-[16px] text-petal">{SUBLINE}</p>}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-20">
        <div className="mx-auto max-w-[480px]">
          {mode === "opening" && <p className="italic-sub pb-8 text-center text-white/70">Opening the camera…</p>}

          {(mode === "idle" || mode === "recording") && (
            <div className="flex flex-col items-center pb-4">
              <p className="micro mb-4 text-white/60">
                {mode === "recording" ? (stage.role === "hook" ? `Stops at ${HOOK_MAX_SEC}s` : `Aim for ~${target}s · tap to stop`) : "Tap to record"}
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
                  {mode === "recording" && (
                    <circle cx="50" cy="50" r="46" fill="none" stroke="#E5D3C7" strokeWidth="4" strokeDasharray={`${ring * 289} 289`} />
                  )}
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
            </div>
          )}

          {mode === "after" && (
            <div className="flex flex-col gap-3" data-testid="after">
              {showNudge ? (
                <>
                  <p className="micro text-white/60">{Math.round(lastSec)}s. Go one level deeper.</p>
                  <p className="heading text-[30px] text-petal">{question.clips[stage.index].nudge}</p>
                  <Btn onClick={addToIt}>Add to it</Btn>
                  <div className="grid grid-cols-2 gap-3">
                    <Btn variant="ghost" onClick={retake}>
                      Retake
                    </Btn>
                    <Btn variant="ghost" onClick={next}>
                      {stage.index < 3 ? "Next" : "Done"}
                    </Btn>
                  </div>
                  {stage.index < 3 && (
                    <Btn variant="quiet" onClick={() => void finishClips()}>
                      Wrap it
                    </Btn>
                  )}
                </>
              ) : (
                <>
                  <p className="micro text-white/60">Got it · {Math.round(lastSec)}s</p>
                  <Btn onClick={next} spear>
                    {stage.role === "hook" ? "Done" : stage.role === "clip" && stage.index < 3 ? "Next cue" : "Next"}
                  </Btn>
                  <div className="grid grid-cols-2 gap-3">
                    <Btn variant="ghost" onClick={retake}>
                      Retake
                    </Btn>
                    {stage.role === "clip" && stage.index < 3 ? (
                      <Btn variant="ghost" onClick={() => void finishClips()}>
                        Wrap it
                      </Btn>
                    ) : stage.role === "followup" ? (
                      <Btn variant="ghost" onClick={toHook}>
                        Skip
                      </Btn>
                    ) : (
                      <span />
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {mode === "idle" && stage.role !== "clip" && (
            <Btn variant="quiet" onClick={stage.role === "hook" ? onDone : toHook}>
              Skip this one
            </Btn>
          )}

          {mode === "thinking" && (
            <div className="pb-8 text-center">
              <Eyebrow className="eyebrow-pulse">The ref is reading your answer</Eyebrow>
              <p className="italic-sub mt-2 text-white/60">Two quick follow-ups, built from what you said.</p>
            </div>
          )}

          {mode === "swap" && (
            <div className="flex flex-col gap-3">
              <Eyebrow>The ref</Eyebrow>
              <p className="heading text-[30px]">Not enough story in this one. Swap the question.</p>
              <Btn onClick={onSwap}>Swap it</Btn>
              <Btn variant="ghost" onClick={toHook}>
                Keep going
              </Btn>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
