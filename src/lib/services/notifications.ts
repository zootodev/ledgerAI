import { REVIEW_THRESHOLD } from "@/lib/ai/rules";
import { requireAuthContext } from "@/lib/services/auth-context";
import type {
  NotificationImport,
  NotificationSummary,
} from "@/lib/notifications";

const NOTIFICATION_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export async function getNotificationSummary(): Promise<NotificationSummary> {
  const { business, isDemo, prisma } = await requireAuthContext();
  const cutoff = new Date(Date.now() - NOTIFICATION_WINDOW_MS);
  const reviewWhere = {
    businessId: business.id,
    categoryId: { not: null },
    aiConfidence: { lt: REVIEW_THRESHOLD },
  };

  const [reviewCount, latestReview, imports] = await Promise.all([
    prisma.transaction.count({ where: reviewWhere }),
    prisma.transaction.findFirst({
      where: reviewWhere,
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
    isDemo
      ? Promise.resolve([])
      : prisma.import.findMany({
          where: {
            businessId: business.id,
            status: { in: ["committed", "failed"] },
            OR: [
              { completedAt: { gte: cutoff } },
              { completedAt: null, createdAt: { gte: cutoff } },
            ],
          },
          orderBy: { createdAt: "desc" },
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
  ]);

  const safeImports: NotificationImport[] = imports.map((item) => {
    if (item.status !== "committed" && item.status !== "failed") {
      throw new Error(`Unexpected import status in notification query: ${item.status}`);
    }
    return {
      id: item.id,
      status: item.status,
      transactionsFound: item.transactionsFound,
      transactionsImported: item.transactionsImported,
      createdAt: item.createdAt.toISOString(),
      completedAt: item.completedAt?.toISOString() ?? null,
    };
  });

  return {
    businessId: business.id,
    isDemo,
    review: {
      count: reviewCount,
      latestCreatedAt: latestReview?.createdAt.toISOString() ?? null,
    },
    imports: safeImports,
  };
}
