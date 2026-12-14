"use client";
// Browser speech recognition, the no-key fallback. Runs live while recording.
// Off on iOS: Safari's recognizer fights MediaRecorder for the mic and can silence the recording.
import { isIOS } from "./media";

type SR = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

function ctor(): (new () => SR) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function speechAvailable(): boolean {
  return !!ctor() && !isIOS();
}

export class LiveTranscript {
  private rec: SR | null = null;
  private finals: string[] = [];
  private interim = "";
  private active = false;
  failed = false;

  start() {
    const C = ctor();
    if (!C) return;
    this.finals = [];
    this.interim = "";
    this.active = true;
    this.failed = false;
    const rec = new C();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) this.finals.push(r[0].transcript.trim());
        else interim += r[0].transcript;
      }
      this.interim = interim.trim();
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        this.failed = true;
        this.active = false;
      }
    };
    // Chrome stops after silence; keep it going for the whole take.
    rec.onend = () => {
      if (this.active) {
        try {
          rec.start();
        } catch {
          this.active = false;
        }
      }
    };
    try {
      rec.start();
      this.rec = rec;
    } catch {
      this.failed = true;
    }
  }

  stop(): string {
    this.active = false;
    try {
      this.rec?.stop();
    } catch {
      /* ignore */
    }
    this.rec = null;
    return [...this.finals, this.interim].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  }
}
