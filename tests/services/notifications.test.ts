import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/services/auth-context", () => ({
  requireAuthContext: vi.fn(),
}));

import { requireAuthContext } from "@/lib/services/auth-context";
import { getNotificationSummary } from "@/lib/services/notifications";
import { REVIEW_THRESHOLD } from "@/lib/ai/rules";

const mockedRequireAuthContext = vi.mocked(requireAuthContext);
const business = { id: "business-1", name: "Test", currency: "USD" };
const prisma = {
  transaction: { count: vi.fn(), findFirst: vi.fn() },
  import: { findMany: vi.fn() },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-23T12:00:00.000Z"));
  prisma.transaction.count.mockResolvedValue(2);
  prisma.transaction.findFirst.mockResolvedValue({
    createdAt: new Date("2026-12-22T09:00:00.000Z"),
  });
  prisma.import.findMany.mockResolvedValue([
    {
      id: "import-1",
      status: "committed",
      transactionsFound: 4,
      transactionsImported: 3,
      createdAt: new Date("2026-12-22T08:00:00.000Z"),
      completedAt: new Date("2026-12-22T08:05:00.000Z"),
      filename: "must-not-leave-service",
      errors: ["must not leave service"],
    },
  ]);
  mockedRequireAuthContext.mockResolvedValue({
    user: { id: "user-1", email: "test@example.com", name: "Test" },
    business,
    prisma: prisma as never,
    isDemo: false,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getNotificationSummary", () => {
  it("uses a business-scoped review count and returns only safe recent import fields", async () => {
    const summary = await getNotificationSummary();

    expect(prisma.transaction.count).toHaveBeenCalledWith({
      where: {
        businessId: business.id,
        categoryId: { not: null },
        aiConfidence: { lt: REVIEW_THRESHOLD },
      },
    });
    expect(prisma.import.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          businessId: business.id,
          status: { in: ["committed", "failed"] },
        }),
        take: 5,
        select: {
          id: true,
          status: true,
          transactionsFound: true,
          transactionsImported: true,
          createdAt: true,
          completedAt: true,
        },
      }),
    );
    expect(summary).toEqual({
      businessId: business.id,
      isDemo: false,
      review: {
        count: 2,
        latestCreatedAt: "2026-12-22T09:00:00.000Z",
      },
      imports: [
        {
          id: "import-1",
          status: "committed",
          transactionsFound: 4,
          transactionsImported: 3,
          createdAt: "2026-12-22T08:00:00.000Z",
          completedAt: "2026-12-22T08:05:00.000Z",
        },
      ],
    });
  });

  it("does not query or return imports for demo sessions", async () => {
    mockedRequireAuthContext.mockResolvedValue({
      user: { id: "demo-user", email: "demo@example.com", name: "Demo" },
      business,
      prisma: prisma as never,
      isDemo: true,
    });

    const summary = await getNotificationSummary();

    expect(prisma.import.findMany).not.toHaveBeenCalled();
    expect(summary.isDemo).toBe(true);
    expect(summary.imports).toEqual([]);
  });

  it("limits imports to the last fourteen days using their event timestamp", async () => {
    await getNotificationSummary();

    const query = prisma.import.findMany.mock.calls[0][0];
    expect(query.where.OR).toEqual([
      { completedAt: { gte: new Date("2026-12-09T12:00:00.000Z") } },
      {
        completedAt: null,
        createdAt: { gte: new Date("2026-12-09T12:00:00.000Z") },
      },
    ]);
  });
});
