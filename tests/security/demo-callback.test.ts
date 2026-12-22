import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isDemoSession: vi.fn(async () => true),
  getAppBaseUrl: vi.fn(async () => "https://ledger.test"),
  getSupabaseServer: vi.fn(),
  clearLastSeenCookie: vi.fn(async () => undefined),
  resolvePostVerificationTarget: vi.fn(),
}));

vi.mock("@/lib/auth/demo", () => ({ isDemoSession: mocks.isDemoSession }));
vi.mock("@/lib/auth/app-url", () => ({ getAppBaseUrl: mocks.getAppBaseUrl }));
vi.mock("@/lib/auth/supabase", () => ({ getSupabaseServer: mocks.getSupabaseServer }));
vi.mock("@/lib/auth/last-seen-cookie", () => ({
  clearLastSeenCookie: mocks.clearLastSeenCookie,
}));
vi.mock("@/lib/auth/post-auth", () => ({
  resolvePostVerificationTarget: mocks.resolvePostVerificationTarget,
}));

import { GET } from "@/app/auth/callback/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isDemoSession.mockResolvedValue(true);
});

describe("auth callback during a demo session", () => {
  it("does not exchange an incoming code or change the demo identity", async () => {
    const response = await GET(
      new Request("https://ledger.test/auth/callback?code=untrusted-code"),
    );

    expect(response.headers.get("location")).toBe("https://ledger.test/overview");
    expect(mocks.getSupabaseServer).not.toHaveBeenCalled();
    expect(mocks.clearLastSeenCookie).not.toHaveBeenCalled();
  });
});
