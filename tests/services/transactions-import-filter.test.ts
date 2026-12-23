import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/services/auth-context", () => ({
  requireAuthContext: vi.fn(),
}));

import { requireAuthContext } from "@/lib/services/auth-context";
import { listTransactions } from "@/lib/services/transactions";
import { transactionListQuerySchema } from "@/lib/validation/transaction";

const mockedRequireAuthContext = vi.mocked(requireAuthContext);
const business = { id: "11111111-1111-4111-8111-111111111111", name: "Test", currency: "USD" };
const prisma = {
  transaction: {
    count: vi.fn(),
    groupBy: vi.fn(),
    findMany: vi.fn(),
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  prisma.transaction.count.mockResolvedValue(0);
  prisma.transaction.groupBy.mockResolvedValue([]);
  prisma.transaction.findMany.mockResolvedValue([]);
  mockedRequireAuthContext.mockResolvedValue({
    user: { id: "user-1", email: "test@example.com", name: "Test" },
    business,
    prisma: prisma as never,
    isDemo: false,
  });
});

describe("transactions importId filter", () => {
  it("accepts a UUID importId query", () => {
    expect(
      transactionListQuerySchema.parse({
        importId: "22222222-2222-4222-8222-222222222222",
      }).importId,
    ).toBe("22222222-2222-4222-8222-222222222222");
  });

  it("scopes the matching transaction query to the authenticated business", async () => {
    const importId = "22222222-2222-4222-8222-222222222222";
    await listTransactions({ importId });

    expect(prisma.transaction.count).toHaveBeenCalledWith({
      where: { businessId: business.id, importId },
    });
    expect(prisma.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { businessId: business.id, importId },
      }),
    );
  });
});
