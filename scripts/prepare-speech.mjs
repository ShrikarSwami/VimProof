// Serve the worker and English model from the same origin as the app.
// Only clients that need local transcription download these assets.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const model = "vosk-model-small-en-us-0.15.zip";
const sha256 = "30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const path = "public/speech/" + model;
await mkdir("public/speech", { recursive: true });
for (const name of ["vosk.worker.js", "vosk.wasm"]) {
  await copyFile("node_modules/@lichess-org/vosk-browser/dist/" + name, "public/speech/" + name);
}
if (await readFile(path).then(hash, () => "") !== sha256) {
  const res = await fetch("https://alphacephei.com/vosk/models/" + model, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error("Speech model download failed: " + res.status);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (hash(bytes) !== sha256) throw new Error("Speech model checksum mismatch");
  await writeFile(path, bytes);
}
