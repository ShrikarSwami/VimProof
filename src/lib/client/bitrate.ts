// Export bitrate that keeps the finished file under ~44 MB, so it fits Supabase's 50 MB upload cap.
// Short cuts keep the old 5 Mbps; a 4-minute cut drops to ~1.3 Mbps, still clean for a talking head.
const BUDGET_BYTES = 44 * 1024 * 1024;
const AUDIO_BPS = 128_000;

export function videoBitrate(totalSec: number): number {
  const fit = (BUDGET_BYTES * 8) / Math.max(1, totalSec) - AUDIO_BPS;
  return Math.round(Math.min(5_000_000, Math.max(1_000_000, fit)));
}
