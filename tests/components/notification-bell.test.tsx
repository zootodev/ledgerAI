import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import {
  buildNotificationItems,
  countUnreadNotifications,
  formatNotificationBadge,
  type NotificationSummary,
} from "@/lib/notifications";
import { NotificationBell } from "@/components/layout/notification-bell";

const summary: NotificationSummary = {
  businessId: "business-1",
  isDemo: false,
  review: {
    count: 3,
    latestCreatedAt: "2026-12-22T10:00:00.000Z",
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
    {
      id: "import-2",
      status: "failed",
      transactionsFound: 2,
      transactionsImported: 0,
      createdAt: "2026-12-22T07:00:00.000Z",
      completedAt: null,
    },
  ],
};

describe("notification bell helpers", () => {
  it("routes committed imports to their transactions and failed imports to import", () => {
    const items = buildNotificationItems(summary);

    expect(items.find((item) => item.id === "import-import-1")?.href).toBe(
      "/transactions?importId=import-1",
    );
    expect(items.find((item) => item.id === "import-import-2")?.href).toBe("/import");
    expect(items[0].label).toBe("3 transactions need review");
  });

  it("omits imports from demo summaries and uses the read-only review link", () => {
    const items = buildNotificationItems({ ...summary, isDemo: true });

    expect(items).toEqual([
      expect.objectContaining({
        id: "review-queue",
        href: "/transactions?lowConfidence=1",
      }),
    ]);
  });

  it("counts only events newer than last seen and caps the badge at 9+", () => {
    const items = buildNotificationItems(summary);

    expect(countUnreadNotifications(items, "2026-12-22T08:04:00.000Z")).toBe(2);
    expect(formatNotificationBadge(9)).toBe("9");
    expect(formatNotificationBadge(10)).toBe("9+");
  });

  it("renders the bell without waiting for the request to resolve", () => {
    const html = renderToStaticMarkup(
      createElement(NotificationBell, { cacheKey: "test@example.com", demo: true }),
    );

    expect(html).toContain('aria-label="Notifications, 0 unread"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="');
  });
});
