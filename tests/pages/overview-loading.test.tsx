import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  isDemoUser: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock("@/lib/auth/demo", () => ({
  isDemoUser: mocks.isDemoUser,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/overview",
}));

import OverviewLoading from "@/app/overview/loading";

describe("OverviewLoading", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps the demo banner and hides Import while the Overview is loading", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      id: "demo-user",
      email: "demo@zooto.local",
    });
    mocks.isDemoUser.mockReturnValue(true);

    const markup = renderToStaticMarkup(await OverviewLoading());

    expect(markup).toContain("You’re viewing demo data (Zooto Fashion Store)");
    expect(markup).not.toContain('href="/import"');
    expect(markup).toContain("Overview");
    expect(markup).toContain('style="height:240px"');
  });
});
