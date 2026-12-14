import { connection } from "next/server";
import { llmEnabled } from "@/lib/ai";
import { getStore } from "@/lib/store";
import { whisperEnabled } from "@/lib/transcribe";

// What's switched on, so the client can pick its fallbacks. Never exposes keys.
export async function GET() {
  await connection(); // read env at request time, not build time
  return Response.json({
    whisper: whisperEnabled(),
    llm: llmEnabled(),
    store: getStore().mode,
    bookingUrl: process.env.NEXT_PUBLIC_BOOKING_URL || "https://ig.me/m/valonmarqs",
  });
}
