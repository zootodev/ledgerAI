import { describe, expect, it } from "vitest";
import { deterministicAskV2Proposal } from "@/lib/ask-v2/deterministic-fallback";

describe("deterministic Ask v2 provider fallback", () => {
  it("maps a clearly supported expense question to a validated proposal", () => {
    expect(
      deterministicAskV2Proposal(
        "What did I spend last month?",
        new Date("2026-12-23T12:00:00.000Z"),
      ),
    ).toEqual({
      tool: "expense_summary",
      period: { kind: "lastMonth" },
    });
  });

  it("does not guess when the deterministic classifier cannot map a supported query", () => {
    expect(deterministicAskV2Proposal("What was my profit?")).toBeNull();
    expect(deterministicAskV2Proposal("How much did I save?")).toBeNull();
  });
});
