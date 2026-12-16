"use client";
// "Read it to me": the browser's own voice (Web Speech API) reads the question out loud.
// No account, no key, no audio file, and nothing is sent to us. Once switched on it stays on,
// so every next question is read too: people who want audio want it for the whole quiz.
// Hidden on browsers that have no voice.
import { useEffect, useRef, useState } from "react";

const KEY = "vp_voice"; // "on" while the person wants questions read out loud

// Natural-sounding voices first; the browser default is often robotic.
const PREFERRED = [/natural/i, /premium/i, /enhanced/i, /google us english/i, /samantha/i, /\bava\b/i, /allison/i, /aria/i, /jenny/i];

function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const en = voices.filter((v) => /^en[-_]?/i.test(v.lang));
  const us = en.filter((v) => /us/i.test(v.lang));
  for (const pool of [us, en]) {
    for (const re of PREFERRED) {
      const hit = pool.find((v) => re.test(v.name));
      if (hit) return hit;
    }
  }
  return us.find((v) => v.localService) ?? us[0] ?? en[0];
}

function readPref(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

function writePref(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "on");
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: it still works for this visit.
  }
}

export default function ReadAloud({ text, disabled = false, className = "" }: { text: string; disabled?: boolean; className?: string }) {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const voice = useRef<SpeechSynthesisVoice | undefined>(undefined);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
    const load = () => {
      voice.current = pickVoice(window.speechSynthesis.getVoices());
    };
    load();
    window.speechSynthesis.addEventListener?.("voiceschanged", load);
    setSupported(true); // eslint-disable-line react-hooks/set-state-in-effect -- feature check is client-only
    setOn(readPref());
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", load);
      window.speechSynthesis.cancel();
    };
  }, []);

  // Read the current question whenever voice is on and the question changes.
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    setSpeaking(false); // eslint-disable-line react-hooks/set-state-in-effect -- mirrors the speech engine
    if (!on || disabled || !text.trim()) return;
    const u = new SpeechSynthesisUtterance(text);
    if (voice.current) {
      u.voice = voice.current;
      u.lang = voice.current.lang;
    } else {
      u.lang = "en-US";
    }
    u.rate = 1;
    u.pitch = 1;
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    // A short beat lets the new screen land before the voice starts.
    const t = setTimeout(() => synth.speak(u), 120);
    return () => {
      clearTimeout(t);
      synth.cancel();
    };
  }, [supported, on, disabled, text]);

  if (!supported) return null;

  const toggle = () => {
    const next = !on;
    if (!next) window.speechSynthesis.cancel();
    writePref(next);
    setOn(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled}
      aria-pressed={on}
      aria-label={on ? "Stop reading questions out loud" : "Read questions out loud"}
      title={on ? "Voice on. Tap to turn it off." : "Read it to me"}
      className={`read-aloud ${className}`}
      data-on={on}
      data-testid="read-aloud"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
        <path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z" />
        {/* Same speaker either way: an X would read as "sound is broken". On = filled, and the waves pulse while it talks. */}
        <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
          <path className={speaking ? "wave wave-1" : ""} d="M16 9.5c.8.7 1.2 1.5 1.2 2.5s-.4 1.8-1.2 2.5" />
          <path className={speaking ? "wave wave-2" : ""} d="M18.6 6.8c1.5 1.4 2.4 3.2 2.4 5.2s-.9 3.8-2.4 5.2" />
        </g>
      </svg>
      {/* An icon alone is a guess; one word makes it obvious. */}
      <span className="read-aloud-label" aria-hidden="true">
        {on ? "On" : "Listen"}
      </span>
    </button>
  );
}
