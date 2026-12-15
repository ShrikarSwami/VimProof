// Lazy-loaded by transcription and export. Both need the same zero point,
// including when the first mic packet arrives after the first camera frame.
import { AudioBufferSink, BlobSource, EncodedPacketSink, Input, MATROSKA, MP4, QTFF, WEBM } from "mediabunny";

export const FPS = 30;
export const RATE = 48_000;

export function presentationEnd(last: { timestamp: number; duration: number }, ticksPerSec: number, audioEnd: number) {
  // Some WebKit fragmented MP4s wrap a negative final frame duration to
  // almost 2^32 ticks. The presentation timestamp itself is still correct.
  const wrapped = last.duration > 60 && last.duration * ticksPerSec >= 2 ** 31;
  const tail = wrapped || last.duration <= 0 ? 1 / FPS : last.duration;
  return Math.max(last.timestamp + tail, audioEnd);
}

export async function openClip(blob: Blob) {
  const input = new Input({ formats: [MP4, QTFF, WEBM, MATROSKA], source: new BlobSource(blob) });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error("No video track");
    const audio = await input.getPrimaryAudioTrack();
    const tracks = audio ? [video, audio] : [video];
    // Negative packet times are decoder preroll (e.g. AAC encoder delay).
    const start = Math.max(0, await input.getFirstTimestamp(tracks));
    const last = await new EncodedPacketSink(video).getPacket(Infinity, { metadataOnly: true });
    if (!last) throw new Error("Empty video track");
    const end = presentationEnd(last, await video.getTimeResolution(), audio ? await audio.computeDuration() : 0);
    const duration = end - start;
    // Prevent a malformed duration from overflowing the Web Audio frame count.
    if (!(duration > 0 && duration * RATE < 2 ** 31)) throw new Error("Invalid clip duration");
    return { input, video, audio, start, duration };
  } catch (e) {
    input.dispose();
    throw e;
  }
}

export type Clip = Awaited<ReturnType<typeof openClip>>;

/** Assemble mono PCM on the clip's presentation timeline, retaining gaps as silence. */
export async function clipAudio(clip: Clip, rate: number, length: number) {
  const { audio, start } = clip;
  if (!audio) return new AudioBuffer({ numberOfChannels: 1, length, sampleRate: rate });

  const sampleRate = await audio.getSampleRate();
  const pcm = new AudioBuffer({ numberOfChannels: 1, length: Math.ceil(length * sampleRate / rate), sampleRate });
  const mono = pcm.getChannelData(0);
  let cursor = 0;
  for await (const { buffer, timestamp } of new AudioBufferSink(audio).buffers()) {
    const offset = Math.round((timestamp - start) * sampleRate);
    // Ignore sub-millisecond rounding in WebM's timebase between adjacent packets.
    if (!cursor || Math.abs(offset - cursor) > sampleRate / 1000) cursor = offset;
    if (cursor >= mono.length) break;
    const end = Math.min(buffer.length, mono.length - cursor);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = Math.max(0, -cursor); i < end; i++) {
        mono[cursor + i] += data[i] / buffer.numberOfChannels;
      }
    }
    cursor += buffer.length;
  }
  if (rate === sampleRate) return pcm;
  const off = new OfflineAudioContext(1, length, rate);
  const source = off.createBufferSource();
  source.buffer = pcm;
  source.connect(off.destination);
  source.start();
  return off.startRendering();
}
