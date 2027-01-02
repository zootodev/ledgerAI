import { describe, expect, it, vi } from "vitest";
import {
  getAskV2DailyQuota,
  getAskV2MinuteQuota,
  ASK_V2_MINUTE_GLOBAL_LIMIT,
  ASK_V2_MINUTE_USER_LIMIT,
  startOfLagosDay,
} from "@/lib/ask-v2/quota";

describe("Ask v2 daily quota", () => {
  it("uses midnight in the Lagos calendar day", () => {
    expect(startOfLagosDay(new Date("2027-01-01T12:00:00.000Z"))).toEqual(
      new Date("2026-12-31T23:00:00.000Z"),
    );
  });

  describe("Ask v2 per-minute quota", () => {
    it("counts user-business and global messages from the last minute", async () => {
      const now = new Date("2027-01-01T12:00:00.000Z");
      const count = vi.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(2);
      const prisma = { assistantMessage: { count } } as never;

      await expect(getAskV2MinuteQuota(prisma, "biz-1", now)).resolves.toEqual({
        allowed: true,
        userCount: 3,
        globalCount: 2,
      });
      expect(count).toHaveBeenNthCalledWith(1, {
        where: {
          role: "user",
          createdAt: { gte: new Date("2027-01-01T11:59:00.000Z") },
          conversation: { is: { businessId: "biz-1" } },
        },
      });
      expect(count).toHaveBeenNthCalledWith(2, {
        where: {
          role: "user",
          createdAt: { gte: new Date("2027-01-01T11:59:00.000Z") },
        },
      });
    });

    it("blocks at either configured minute cap", async () => {
      const count = vi.fn().mockResolvedValueOnce(ASK_V2_MINUTE_USER_LIMIT).mockResolvedValueOnce(0);
      const prisma = { assistantMessage: { count } } as never;
      await expect(getAskV2MinuteQuota(prisma, "biz-1")).resolves.toMatchObject({
        allowed: false,
      });

      count.mockReset().mockResolvedValueOnce(0).mockResolvedValueOnce(ASK_V2_MINUTE_GLOBAL_LIMIT);
      await expect(getAskV2MinuteQuota(prisma, "biz-1")).resolves.toMatchObject({
        allowed: false,
      });
    });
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
