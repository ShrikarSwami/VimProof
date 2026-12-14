import { afterEach, describe, expect, it, vi } from "vitest";
import { checkPassword, makeToken, verifyToken } from "@/lib/auth";

afterEach(() => vi.unstubAllEnvs());

describe("admin auth", () => {
  it("signs and verifies a session token", () => {
    vi.stubEnv("ADMIN_PASSWORD", "hunter22");
    expect(checkPassword("hunter22")).toBe(true);
    expect(checkPassword("nope")).toBe(false);
    const t = makeToken();
    expect(verifyToken(t)).toBe(true);
    expect(verifyToken(t + "x")).toBe(false);
    vi.stubEnv("ADMIN_PASSWORD", "changed");
    expect(verifyToken(t)).toBe(false);
  });
  it("locks admin in production with no password", () => {
    vi.stubEnv("ADMIN_PASSWORD", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(checkPassword("vimproof")).toBe(false);
    expect(verifyToken("1.abc")).toBe(false);
  });
});
