import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseStore } from "@/lib/store";
import type { Submission } from "@/lib/types";

const sub = {
  id: "sub_t", createdAt: "2026-12-15T00:00:00Z", name: "T", amountCents: 1, timeframe: "week", statsSource: "typed",
  questionIds: [], segments: [{ role: "intro", index: 0, questionId: null, prompt: "p", durationSec: 1, transcript: "", words: [], source: "none" }],
  transcript: "", answerSec: 1, videoSec: 0, transcriptSource: "none", video: null, deviceType: "laptop", device: "",
} as Submission;

/** Fake client that behaves like a project whose submissions table predates device_type. */
function oldSchemaDb() {
  const writes: { table: string; row: Record<string, unknown> | Record<string, unknown>[] }[] = [];
  const db = {
    from: (table: string) => ({
      upsert: async (row: Record<string, unknown>) => {
        writes.push({ table, row });
        if (table === "submissions" && "device_type" in row)
          return { error: { message: "Could not find the 'device_type' column of 'submissions' in the schema cache" } };
        return { error: null };
      },
    }),
  };
  return { db: db as unknown as SupabaseClient, writes };
}

describe("supabase store", () => {
  it("still saves on an older schema without device_type", async () => {
    const { db, writes } = oldSchemaDb();
    await new SupabaseStore(db).insertSubmission(sub);
    const subWrites = writes.filter((w) => w.table === "submissions");
    expect(subWrites).toHaveLength(2);
    expect(subWrites[1].row).not.toHaveProperty("device_type");
    expect((subWrites[1].row as { data: Submission }).data.deviceType).toBe("laptop");
    expect(writes.some((w) => w.table === "answers")).toBe(true);
  });
});
