// Offline export. The frame number is the only output clock, regardless of
// decoding speed, dropped display frames or time spent loading the next file.
import {
  AudioBufferSource, BufferTarget, CanvasSink, CanvasSource, Mp4OutputFormat,
  Output, Quality, WebMOutputFormat, canEncodeAudio, canEncodeVideo,
} from "mediabunny";
import { videoBitrate } from "./bitrate";
import { clipAudio, FPS, openClip, RATE } from "./clip";
import type { BeginScene, RenderResult, Scene } from "./render";

// Keep one lazy entry for both phases. Separate dynamic imports let Turbopack
// bundle two incompatible copies of Mediabunny's packet classes.
export { clipAudio, openClip };

export async function encode(
  canvas: HTMLCanvasElement,
  scenes: Scene[],
  begin: BeginScene,
): Promise<RenderResult> {
  const { width, height } = canvas;
  const videoOpts = { width, height, frameRate: FPS };
  const audioOpts = { sampleRate: RATE, numberOfChannels: 1 };
  const mp4 = await canEncodeVideo("avc", videoOpts) && await canEncodeAudio("aac", audioOpts);
  if (!mp4 && !(await canEncodeVideo("vp8", videoOpts) && await canEncodeAudio("opus", audioOpts))) {
    throw new Error("No supported encoder pair");
  }
  const output = new Output({
    format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const video = new CanvasSource(canvas, { codec: mp4 ? "avc" : "vp8", quality: new Quality({ bitrate: videoBitrate(scenes.reduce((a, s) => a + (s.kind === "card" ? s.dur : s.take.durationSec), 0)) }) });
  const audio = new AudioBufferSource({ codec: mp4 ? "aac" : "opus", quality: new Quality({ bitrate: 128_000 }) });
  output.addVideoTrack(video, { frameRate: FPS });
  output.addAudioTrack(audio);

  let frame = 0;
  try {
    await output.start();
    for (const scene of scenes) {
      const draw = await begin(scene); // waits only if this clip's captions are still being written
      const clip = scene.kind === "clip" ? await openClip(scene.take.blob) : null;
      try {
        const duration = clip?.duration ?? (scene.kind === "card" ? scene.dur : scene.take.durationSec);
        const count = Math.max(1, Math.round(duration * FPS));
        // Exactly 1,600 samples per frame, including actual silence for every card.
        const length = count * (RATE / FPS);
        await audio.add(clip
          ? await clipAudio(clip, RATE, length)
          : new AudioBuffer({ ...audioOpts, length }));
        if (clip) {
          const sink = new CanvasSink(clip.video, { width, height, fit: scene.kind === "clip" && scene.take.fit ? "contain" : "cover", poolSize: 2 });
          const first = await clip.video.getFirstTimestamp();
          const times = Array.from({ length: count }, (_, i) => Math.max(first, clip.start + i / FPS));
          let i = 0;
          for await (const source of sink.canvasesAtTimestamps(times)) {
            if (!source) throw new Error("Missing video frame");
            draw(i++ / FPS, source.canvas);
            await video.add(frame++ / FPS, 1 / FPS);
          }
          if (i !== count) throw new Error("Incomplete clip");
        } else {
          for (let i = 0; i < count; i++) {
            draw(i / FPS);
            await video.add(frame++ / FPS, 1 / FPS);
          }
        }
      } finally {
        clip?.input.dispose();
      }
    }
    await output.finalize();
    const mime = mp4 ? "video/mp4" : "video/webm";
    return { blob: new Blob([output.target.buffer!], { type: mime }), mime, width, height, durationSec: frame / FPS };
  } catch (e) {
    if (output.state === "started") await output.cancel();
    throw e;
  }
}
