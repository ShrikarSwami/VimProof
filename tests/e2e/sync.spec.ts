import { devices, expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// Optional macOS media regression. Some files start their audio track 300ms
// late but have correspondingly less leading silence in the PCM.
test.skip(!process.env.SYNC_TEST || !!process.env.E2E_BASE_URL, "requires local Chrome, say and FFmpeg");

function fixture(dir: string, portrait: boolean, delay: number) {
  const file = path.join(dir, delay + (portrait ? ".mp4" : ".webm"));
  const size = portrait ? "360x640" : "640x360";
  execFileSync("ffmpeg", [
    "-v", "error", "-y", "-f", "lavfi", "-i",
    `color=blue:s=${size}:r=30:d=2.5,drawbox=color=lime:t=fill:enable='between(t,0.6,0.84)+between(t,1.7,1.94)'`,
    "-i", path.join(dir, "one.aiff"), "-i", path.join(dir, "two.aiff"),
    "-filter_complex", `[1:a]adelay=${600 - delay}[a];[2:a]adelay=${1700 - delay}[b];[a][b]amix=inputs=2,apad,atrim=duration=${2.5 - delay / 1000},asetpts=PTS+${delay / 1000}/TB`,
    "-ar", portrait ? "44100" : "48000", "-c:a", portrait ? "aac" : "libopus", "-c:v", portrait ? "libx264" : "libvpx-vp9", file,
  ]);
  return readFileSync(file).toString("base64");
}

function onsets(file: string) {
  const decode = (...args: string[]) => execFileSync("ffmpeg", ["-v", "error", "-i", file, ...args, "-"], { maxBuffer: 50_000_000 });
  const pcm = decode("-af", "aresample=async=1:first_pts=0", "-ar", "16000", "-ac", "1", "-f", "s16le");
  const audio: number[] = [], flash: number[] = [], caption: number[] = [];
  const lastSeen = new Map<number[], number>();
  function mark(events: number[], t: number) {
    if (t - (lastSeen.get(events) ?? -1) > 0.15) events.push(t);
    lastSeen.set(events, t);
  }
  for (let i = 0; i < pcm.length; i += 2) {
    if (Math.abs(pcm.readInt16LE(i)) > 500) mark(audio, i / 32000);
  }
  // Read the red word highlight only inside the caption band on blue/green frames.
  const rgb = decode("-vf", "fps=60,crop=720:384:0:600,scale=90:48", "-pix_fmt", "rgb24", "-f", "rawvideo");
  const stride = 90 * 48 * 3;
  for (let p = 0; p < rgb.length; p += stride) {
    const t = p / stride / 60;
    if (rgb[p + 1] > 200 && rgb[p] < 45) mark(flash, t);
    if (rgb[p + 1] < 200 && rgb[p + 2] < 200) continue;
    let red = 0;
    for (let i = p + 34 * 90 * 3; i < p + stride; i += 3) {
      if (rgb[i] > 145 && rgb[i + 1] < 130 && rgb[i + 2] < 140) red++;
    }
    if (red > 6) mark(caption, t);
  }
  return { audio, flash, caption };
}

for (const portrait of [true, false]) {
  test.describe(portrait ? "portrait MP4" : "landscape WebM", () => {
    test.use(portrait ? {} : { userAgent: devices["Desktop Chrome"].userAgent, isMobile: false, hasTouch: false, viewport: { width: 1280, height: 800 } });
    test("spoken words, flashes and burned highlights stay together through six takes", async ({ page }, info) => {
      const dir = info.outputPath(".");
      for (const word of ["one", "two"]) execFileSync("say", ["-v", "Samantha", "-r", "150", "-o", path.join(dir, word + ".aiff"), word]);
      const clips = [fixture(dir, portrait, 0), fixture(dir, portrait, 300)];
      // Substitute known camera files. Leave transcription, stitching and export intact.
      await page.addInitScript(({ clips, portrait }) => {
        let index = 0;
        const start = MediaRecorder.prototype.start;
        MediaRecorder.prototype.start = function (slice) {
          if (index < 6) {
            const bytes = Uint8Array.from(atob(clips[index++ % 2]), (s) => s.charCodeAt(0));
            const blob = new Blob([bytes], { type: portrait ? "video/mp4" : "video/webm" });
            Object.defineProperty(this, "mimeType", { value: blob.type });
            const send = this.ondataavailable;
            this.ondataavailable = () => {
              this.ondataavailable = null;
              send?.call(this, new BlobEvent("dataavailable", { data: blob }));
            };
          }
          start.call(this, slice);
        };
      }, { clips, portrait });
      await page.goto("/proof");
      if (!portrait) await page.getByTestId("use-laptop").click();
      await page.getByLabel("Your name").fill("Sync Check");
      await page.getByLabel("Amount in dollars").fill("300");
      await page.getByRole("button", { name: "Next" }).click();
      await page.getByTestId("ready").click();
      for (let i = 0; i < 6; i++) {
        await page.getByTestId("record").click();
        await page.waitForTimeout(450); // wall time intentionally differs from file duration
        await page.getByTestId("record").click();
        await page.getByRole("button", { name: i === 5 ? "Finish" : /Next/ }).click();
      }
      await expect(page.getByRole("heading", { name: "Check your words." })).toBeVisible({ timeout: 60000 });
      const text = await page.locator("textarea").evaluateAll((els) => els.map((el) => (el as HTMLTextAreaElement).value));
      await page.getByTestId("captions-next").click();
      await page.getByTestId("make").click();
      const video = page.getByTestId("final-video");
      await expect(video).toBeVisible({ timeout: 60000 });
      const output = info.outputPath("cut.mp4");
      const url = await video.evaluate(async (v: HTMLVideoElement) => {
        const reader = new FileReader();
        reader.readAsDataURL(await (await fetch(v.src)).blob());
        return new Promise<string>((resolve) => { reader.onload = () => resolve(String(reader.result)); });
      });
      writeFileSync(output, Buffer.from(url.split(",")[1], "base64"));
      const { audio, flash, caption } = onsets(output);
      console.log({ audio, flash, caption });
      expect(audio).toHaveLength(12);
      expect(flash).toHaveLength(12);
      expect(caption).toHaveLength(12);
      for (const [i, time] of audio.entries()) {
        expect(Math.abs(time - flash[i]), `A/V at word ${i}`).toBeLessThan(0.075);
        expect(Math.abs(time - caption[i]), `highlight at word ${i}`).toBeLessThan(0.12);
      }
      expect(text).toEqual(Array(6).fill("one two"));
    });
  });
}
