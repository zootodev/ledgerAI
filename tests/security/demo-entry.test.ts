import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  isDemoModeEnabled: vi.fn(() => true),
  getConfiguredDemoEmail: vi.fn(() => "demo@zooto.local"),
  getCurrentUser: vi.fn(async () => null as { id: string; email: string } | null),
  getSupabaseServer: vi.fn(),
  clearLastSeenCookie: vi.fn(async () => undefined),
  consumeConfiguredLimit: vi.fn(async () => ({
    ok: true,
    remaining: 5,
    retryAfterSeconds: 0,
  })),
  getRequestClientIp: vi.fn(async () => "203.0.113.12"),
  signInWithPassword: vi.fn(),
}));

vi.mock("@/lib/auth/demo", () => ({
  DEMO_LOGIN_PASSWORD_ENV: "DEMO_LOGIN_PASSWORD",
  isDemoModeEnabled: mocks.isDemoModeEnabled,
  getConfiguredDemoEmail: mocks.getConfiguredDemoEmail,
}));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/auth/supabase", () => ({
  getSupabaseServer: mocks.getSupabaseServer,
}));
vi.mock("@/lib/auth/last-seen-cookie", () => ({
  clearLastSeenCookie: mocks.clearLastSeenCookie,
}));
vi.mock("@/lib/security/rate-limit", () => ({
  consumeConfiguredLimit: mocks.consumeConfiguredLimit,
  getRequestClientIp: mocks.getRequestClientIp,
}));

import { POST } from "@/app/auth/demo/route";

const originalPassword = process.env.DEMO_LOGIN_PASSWORD;

function request() {
  return new NextRequest("https://ledger.test/auth/demo", { method: "POST" });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.DEMO_LOGIN_PASSWORD = "test-demo-password";
  mocks.isDemoModeEnabled.mockReturnValue(true);
  mocks.getCurrentUser.mockResolvedValue(null);
  mocks.getSupabaseServer.mockResolvedValue({
    auth: { signInWithPassword: mocks.signInWithPassword },
  });
  mocks.consumeConfiguredLimit.mockResolvedValue({
    ok: true,
    remaining: 5,
    retryAfterSeconds: 0,
  });
  mocks.signInWithPassword.mockResolvedValue({ error: null });
});

afterEach(() => {
  if (originalPassword === undefined) delete process.env.DEMO_LOGIN_PASSWORD;
  else process.env.DEMO_LOGIN_PASSWORD = originalPassword;
});

describe("demo entry route", () => {
  it("signs into only the configured demo account", async () => {
    const response = await POST(request());
    const redirect = response.headers.get("location");

    expect(response.status).toBe(303);
    expect(redirect).toBe("https://ledger.test/overview");
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: "demo@zooto.local",
      password: "test-demo-password",
    });
  });

  it("maps Supabase Auth throttling to the landing-page retry state", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      error: { status: 429, message: "Too many requests" },
    });

    const response = await POST(request());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toContain("demo=rate_limited");
  });

  it("keeps the demo entry disabled unless explicitly enabled", async () => {
    mocks.isDemoModeEnabled.mockReturnValue(false);

    const response = await POST(request());

    expect(response.headers.get("location")).toContain("demo=unavailable");
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it("rejects cross-origin demo sign-in posts", async () => {
    const crossOriginRequest = new NextRequest("https://ledger.test/auth/demo", {
      method: "POST",
      headers: { origin: "https://attacker.test" },
    });

    const response = await POST(crossOriginRequest);

    expect(response.headers.get("location")).toContain("demo=unavailable");
    expect(mocks.consumeConfiguredLimit).not.toHaveBeenCalled();
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it("does not replace an existing authenticated session", async () => {
    mocks.getCurrentUser.mockResolvedValue({ id: "real-user", email: "real@example.com" });

    const response = await POST(request());

    expect(response.headers.get("location")).toContain("/overview");
    expect(mocks.consumeConfiguredLimit).not.toHaveBeenCalled();
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });
});
