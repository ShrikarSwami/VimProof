// English word times without a server key. One worker per recording session,
// one recognizer per clip so timestamps always restart at zero.
import { VoskClient } from "@lichess-org/vosk-browser";
import type { Word } from "../types";

let client: VoskClient | undefined;
let ready: Promise<VoskClient> | undefined;

/** Start loading the on-device speech model now (about 40 MB), so it's ready before the first clip is done. */
export function warmSpeech() {
  void (ready ??= load()).catch(() => {
    ready = undefined; // try again on the next clip
  });
}

export function releaseSpeech() {
  client?.terminate();
  client = undefined;
  ready = undefined;
}

function load() {
  return new Promise<VoskClient>((resolve, reject) => {
    const model = new VoskClient({
      modelUrl: "/speech/vosk-model-small-en-us-0.15.zip",
      workerUrl: "/speech/vosk.worker.js",
      wasmUrl: "/speech/vosk.wasm",
      logLevel: -1,
    });
    client = model;
    const timeout = setTimeout(() => reject(new Error("Speech model timeout")), 60_000);
    model.on("load", () => {
      clearTimeout(timeout);
      resolve(model);
    });
    model.on("error", () => {
      clearTimeout(timeout);
      reject(new Error("Speech model unavailable"));
    });
  });
}

export async function localWords(samples: Float32Array, rate: number): Promise<Word[]> {
  const model = await (ready ??= load());
  const rec = new model.KaldiRecognizer(rate);
  const words: Word[] = [];
  // Each audio chunk returns either a partial or an endpoint. Requesting
  // the final tail produces exactly one further result (sometimes empty).
  const chunk = rate * 5;
  let remaining = Math.ceil(samples.length / chunk) + 1;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<Word[]>((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error("Speech recognition timeout")), 60_000);
      const received = () => { if (--remaining === 0) resolve(words); };
      rec.on("error", () => reject(new Error("Could not recognize clip")));
      rec.on("partialresult", received);
      rec.on("result", (msg) => {
        if (msg.event !== "result") return;
        for (const w of msg.result.result ?? []) words.push({ w: w.word, s: w.start, e: w.end });
        received();
      });
      rec.setWords(true);
      for (let i = 0; i < samples.length; i += chunk) {
        rec.acceptWaveformFloat(samples.subarray(i, i + chunk), rate);
      }
      rec.retrieveFinalResult();
    });
  } finally {
    clearTimeout(timeout);
    rec.remove();
  }
}
