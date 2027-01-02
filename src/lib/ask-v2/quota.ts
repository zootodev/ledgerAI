import type { PrismaClient } from "@/generated/prisma/client";

export const ASK_V2_DAILY_USER_LIMIT = 10;
export const ASK_V2_DAILY_GLOBAL_LIMIT = 80;
export const ASK_V2_MINUTE_USER_LIMIT = 4;
// A successful question can use Groq once for interpretation and once for narration.
export const ASK_V2_MINUTE_GLOBAL_LIMIT = 3;
export const ASK_V2_DAILY_QUOTA_ERROR =
  "Ask is busy right now, try again in a few minutes";

export interface AskV2DailyQuota {
  allowed: boolean;
  questionsRemaining: number;
  userCount: number;
  globalCount: number;
}

export interface AskV2MinuteQuota {
  allowed: boolean;
  userCount: number;
  globalCount: number;
}

export function startOfLagosDay(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: "year" | "month" | "day") =>
    Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day")) - 60 * 60 * 1000);
}

export async function getAskV2DailyQuota(
  prisma: PrismaClient,
  businessId: string,
  now = new Date(),
): Promise<AskV2DailyQuota> {
  const createdAt = { gte: startOfLagosDay(now) };
  const [userCount, globalCount] = await Promise.all([
    prisma.assistantMessage.count({
      where: {
        role: "user",
        createdAt,
        conversation: { is: { businessId } },
      },
    }),
    prisma.assistantMessage.count({
      where: { role: "user", createdAt },
    }),
  ]);
  const userRemaining = Math.max(0, ASK_V2_DAILY_USER_LIMIT - userCount);
  const globalRemaining = Math.max(0, ASK_V2_DAILY_GLOBAL_LIMIT - globalCount);

  return {
    allowed:
      userCount < ASK_V2_DAILY_USER_LIMIT &&
      globalCount < ASK_V2_DAILY_GLOBAL_LIMIT,
    questionsRemaining: Math.min(userRemaining, globalRemaining),
    userCount,
    globalCount,
  };
}

export async function getAskV2MinuteQuota(
  prisma: PrismaClient,
  businessId: string,
  now = new Date(),
): Promise<AskV2MinuteQuota> {
  const createdAt = { gte: new Date(now.getTime() - 60_000) };
  const [userCount, globalCount] = await Promise.all([
    prisma.assistantMessage.count({
      where: {
        role: "user",
        createdAt,
        conversation: { is: { businessId } },
      },
    }),
    prisma.assistantMessage.count({
      where: { role: "user", createdAt },
    }),
  ]);

  return {
    allowed:
      userCount < ASK_V2_MINUTE_USER_LIMIT &&
      globalCount < ASK_V2_MINUTE_GLOBAL_LIMIT,
    userCount,
    globalCount,
  };
}
