import { expect, it } from "vitest";
import { presentationEnd } from "@/lib/client/clip";

it("ignores a wrapped WebKit final sample duration but keeps the true audio tail", () => {
  // Captured from WebKit's fragmented MP4 at 600 ticks per second.
  const video = { timestamp: 2.558333333333333, duration: 7158278.821666666 };
  expect(presentationEnd(video, 600, 2.56)).toBeCloseTo(2.59, 2);
  expect(presentationEnd(video, 600, 2.7)).toBe(2.7);
  expect(presentationEnd({ timestamp: 2.5, duration: 0.2 }, 600, 2.56)).toBe(2.7);
});
