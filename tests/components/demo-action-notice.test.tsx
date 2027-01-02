import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
}));

vi.mock("@/components/ui/use-toast", () => ({ toast: mocks.toast }));

import {
  showActionFailureNotice,
  showDemoActionNotice,
} from "@/components/ui/demo-action-notice";
import {
  buildNotificationItems,
  countUnreadNotifications,
} from "@/lib/notifications";

beforeEach(() => mocks.toast.mockClear());

describe("demo action notices", () => {
  it("shows demo refusals as the neutral demo notice with a signup link", () => {
    expect(
      showActionFailureNotice(
        { ok: false, reason: "demo", error: "This action isn't available in the demo." },
        "Couldn't review this group",
      ),
    ).toBe(true);

    expect(mocks.toast).toHaveBeenCalledOnce();
    const [tone, input] = mocks.toast.mock.calls[0];
    expect(tone).toBe("info");
    expect(input.title).toBe("Demo mode");
    const description = renderToStaticMarkup(
      React.createElement(React.Fragment, null, input.description),
    );
    expect(description).toContain(
      "Changes aren&#x27;t saved in the demo. Create your own account to keep your work.",
    );
    expect(description).toContain('href="/signup"');
    expect(description).toContain(">Create account</a>");
    expect(tone).not.toBe("danger");
  });

  it("keeps real action errors on the danger toast with their existing title", () => {
    expect(
      showActionFailureNotice(
        { ok: false, error: "Database unavailable." },
        "Couldn't review this group",
      ),
    ).toBe(false);

    expect(mocks.toast).toHaveBeenCalledWith("danger", {
      title: "Couldn't review this group",
      description: "Database unavailable.",
    });
  });

  it("does not change notification items or their unread count", () => {
    const summary = {
      businessId: "biz-1",
      isDemo: true,
      review: { count: 2, latestCreatedAt: "2027-01-02T10:00:00.000Z" },
      imports: [],
    };
    const items = buildNotificationItems(summary);
    const before = countUnreadNotifications(items, null);

    showDemoActionNotice({ reason: "demo" });

    expect(buildNotificationItems(summary)).toEqual(items);
    expect(countUnreadNotifications(items, null)).toBe(before);
  });
});
