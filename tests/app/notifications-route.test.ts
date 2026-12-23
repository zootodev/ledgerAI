import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getNotificationSummary: vi.fn(),
}));

vi.mock("@/lib/services/notifications", () => ({
  getNotificationSummary: mocks.getNotificationSummary,
}));

vi.mock("@/lib/services/auth-context", () => ({
  AuthorizationError: class AuthorizationError extends Error {},
}));

import { AuthorizationError } from "@/lib/services/auth-context";
import { GET } from "@/app/api/notifications/route";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/notifications", () => {
  it("returns the summary with no-store caching", async () => {
    const summary = {
      businessId: "business-1",
      isDemo: false,
      review: { count: 0, latestCreatedAt: null },
      imports: [],
    };
    mocks.getNotificationSummary.mockResolvedValue(summary);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(summary);
  });

  it("returns 401 with no-store when auth context is unavailable", async () => {
    mocks.getNotificationSummary.mockRejectedValue(
      new AuthorizationError("No authenticated session"),
    );

    const response = await GET();

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("does not turn unexpected service errors into an empty feed", async () => {
    mocks.getNotificationSummary.mockRejectedValue(new Error("database unavailable"));

    await expect(GET()).rejects.toThrow("database unavailable");
  });
});
