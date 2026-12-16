import { describe, expect, it } from "vitest";
import { cleanHandle, cleanName, cleanPhone, isTestName, formatMoney, isEmail, parseAmountToCents, payPeriod } from "@/lib/format";

describe("format", () => {
  it("parses messy amounts", () => {
    expect(parseAmountToCents("$16,137")).toBe(1_613_700);
    expect(parseAmountToCents("2.5k")).toBe(250_000);
    expect(parseAmountToCents("3K")).toBe(300_000);
    expect(parseAmountToCents("1m")).toBe(100_000_000);
    expect(parseAmountToCents("abc")).toBeNull();
    expect(parseAmountToCents("0")).toBeNull();
    expect(parseAmountToCents("")).toBeNull();
  });
  it("formats money proof-style", () => {
    expect(formatMoney(1_613_700)).toBe("$16,137");
    expect(formatMoney(508_249)).toBe("$5,082");
  });
  it("builds a pay period ending today", () => {
    expect(payPeriod("week", new Date(2026, 11, 14))).toBe("12/8 – 12/14/26");
    expect(payPeriod("today", new Date(2026, 11, 14))).toBe("12/14/26");
  });
  it("cleans contact fields", () => {
    expect(cleanName("  collin   west ")).toBe("Collin West");
    expect(cleanPhone("(305) 555-0199")).toBe("+13055550199");
    expect(isEmail("a@b.co")).toBe(true);
    expect(isEmail("nope@x")).toBe(false);
    expect(cleanHandle("https://instagram.com/ValonMarqs/")).toBe("@valonmarqs");
    expect(isTestName("TEST Bucket Check - Delete Me")).toBe(true);
    expect(isTestName("test")).toBe(true);
    expect(isTestName("Delete Me")).toBe(true);
    expect(isTestName("Testa Rosa")).toBe(false);
    expect(isTestName("Collin West")).toBe(false);
  });
});
