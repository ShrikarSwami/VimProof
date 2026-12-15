"use client";
import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 1024px)"; // Tailwind's lg: where the side panels appear

function subscribe(cb: () => void) {
  const m = matchMedia(QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}

/** True when the screen is wide enough for panels beside the frame. False during prerender. */
export function useWide() {
  return useSyncExternalStore(subscribe, () => matchMedia(QUERY).matches, () => false);
}
