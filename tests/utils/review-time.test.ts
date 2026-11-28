import { describe, expect, it } from "vitest";
import { reviewTimeEstimate } from "@/lib/utils/review-time";

describe("review time estimate", () => {
  it("uses roughly five seconds per group, rounded up to at least a minute", () => {
    expect(reviewTimeEstimate(0)).toBe("about 1 minute");
    expect(reviewTimeEstimate(1)).toBe("about 1 minute");
    expect(reviewTimeEstimate(12)).toBe("about 1 minute");
    expect(reviewTimeEstimate(85)).toBe("about 7 minutes");
    expect(reviewTimeEstimate(120)).toBe("about 10 minutes");
  });
});
