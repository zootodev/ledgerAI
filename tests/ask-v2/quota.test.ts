import { describe, expect, it, vi } from "vitest";
import {
  getAskV2DailyQuota,
  startOfLagosDay,
} from "@/lib/ask-v2/quota";

describe("Ask v2 daily quota", () => {
  it("uses midnight in the Lagos calendar day", () => {
    expect(startOfLagosDay(new Date("2027-01-01T12:00:00.000Z"))).toEqual(
      new Date("2026-12-31T23:00:00.000Z"),
    );
  });

  it("counts user-business and global messages and returns the tightest remaining cap", async () => {
    const count = vi.fn().mockResolvedValueOnce(9).mockResolvedValueOnce(79);
    const prisma = { assistantMessage: { count } } as never;
    const quota = await getAskV2DailyQuota(
      prisma,
      "biz-1",
      new Date("2027-01-01T12:00:00.000Z"),
    );

    expect(count).toHaveBeenNthCalledWith(1, {
      where: {
        role: "user",
        createdAt: { gte: new Date("2026-12-31T23:00:00.000Z") },
        conversation: { is: { businessId: "biz-1" } },
      },
    });
    expect(count).toHaveBeenNthCalledWith(2, {
      where: {
        role: "user",
        createdAt: { gte: new Date("2026-12-31T23:00:00.000Z") },
      },
    });
    expect(quota).toMatchObject({
      allowed: true,
      questionsRemaining: 1,
      userCount: 9,
      globalCount: 79,
    });
  });

  it("blocks when either daily cap is reached and propagates count failures", async () => {
    const count = vi.fn().mockResolvedValueOnce(10).mockResolvedValueOnce(12);
    const prisma = { assistantMessage: { count } } as never;
    await expect(getAskV2DailyQuota(prisma, "biz-1")).resolves.toMatchObject({
      allowed: false,
      questionsRemaining: 0,
    });

    count.mockReset().mockResolvedValueOnce(1).mockResolvedValueOnce(80);
    await expect(getAskV2DailyQuota(prisma, "biz-1")).resolves.toMatchObject({
      allowed: false,
      questionsRemaining: 0,
    });

    count.mockReset().mockRejectedValue(new Error("database unavailable"));
    await expect(getAskV2DailyQuota(prisma, "biz-1")).rejects.toThrow(
      "database unavailable",
    );
  });
});
