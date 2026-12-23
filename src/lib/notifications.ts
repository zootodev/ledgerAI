export type NotificationImportStatus = "committed" | "failed";

export interface NotificationImport {
  id: string;
  status: NotificationImportStatus;
  transactionsFound: number;
  transactionsImported: number;
  createdAt: string;
  completedAt: string | null;
}

export interface NotificationSummary {
  businessId: string;
  isDemo: boolean;
  review: {
    count: number;
    latestCreatedAt: string | null;
  };
  imports: NotificationImport[];
}

export interface NotificationItem {
  id: string;
  label: string;
  href: string;
  createdAt: string;
}

export function isNotificationSummary(value: unknown): value is NotificationSummary {
  if (!value || typeof value !== "object") return false;
  const summary = value as Record<string, unknown>;
  if (
    typeof summary.businessId !== "string" ||
    typeof summary.isDemo !== "boolean" ||
    !summary.review ||
    typeof summary.review !== "object" ||
    !Array.isArray(summary.imports)
  ) {
    return false;
  }

  const review = summary.review as Record<string, unknown>;
  if (
    typeof review.count !== "number" ||
    !Number.isInteger(review.count) ||
    review.count < 0 ||
    (review.latestCreatedAt !== null &&
      (typeof review.latestCreatedAt !== "string" ||
        !Number.isFinite(Date.parse(review.latestCreatedAt)))) ||
    (review.count > 0 && review.latestCreatedAt === null) ||
    summary.imports.length > 5
  ) {
    return false;
  }

  return summary.imports.every((item: unknown) => {
    if (!item || typeof item !== "object") return false;
    const imported = item as Record<string, unknown>;
    return (
      typeof imported.id === "string" &&
      (imported.status === "committed" || imported.status === "failed") &&
      typeof imported.transactionsFound === "number" &&
      Number.isInteger(imported.transactionsFound) &&
      typeof imported.transactionsImported === "number" &&
      Number.isInteger(imported.transactionsImported) &&
      typeof imported.createdAt === "string" &&
      Number.isFinite(Date.parse(imported.createdAt)) &&
      (imported.completedAt === null ||
        (typeof imported.completedAt === "string" &&
          Number.isFinite(Date.parse(imported.completedAt))))
    );
  });
}

export function buildNotificationItems(
  summary: NotificationSummary,
): NotificationItem[] {
  const items: NotificationItem[] = [];

  if (summary.review.count > 0 && summary.review.latestCreatedAt) {
    items.push({
      id: "review-queue",
      label:
        summary.review.count === 1
          ? "1 transaction needs review"
          : `${summary.review.count} transactions need review`,
      href: summary.isDemo ? "/transactions?lowConfidence=1" : "/review",
      createdAt: summary.review.latestCreatedAt,
    });
  }

  if (!summary.isDemo) {
    for (const imported of summary.imports) {
      items.push({
        id: `import-${imported.id}`,
        label:
          imported.status === "committed"
            ? `Import completed - ${imported.transactionsImported} transactions imported`
            : `Import failed - ${imported.transactionsFound} transactions found`,
        href:
          imported.status === "committed"
            ? `/transactions?importId=${encodeURIComponent(imported.id)}`
            : "/import",
        createdAt: imported.completedAt ?? imported.createdAt,
      });
    }
  }

  return items.sort(
    (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt),
  );
}

export function countUnreadNotifications(
  items: NotificationItem[],
  lastSeenAt: string | null,
): number {
  const lastSeen = lastSeenAt ? Date.parse(lastSeenAt) : Number.NEGATIVE_INFINITY;
  return items.filter((item) => Date.parse(item.createdAt) > lastSeen).length;
}

export function formatNotificationBadge(count: number): string {
  return count > 9 ? "9+" : String(count);
}
