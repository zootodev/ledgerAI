import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import type { CookieOptions } from "@supabase/ssr";
import { LAST_SEEN_COOKIE } from "@/lib/auth/session-limits";

const mocks = vi.hoisted(() => ({
  next: vi.fn(),
  redirect: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
  getClaims: vi.fn(),
  signOut: vi.fn(),
  createServerClient: vi.fn(),
}));

type CookiePair = {
  name: string;
  value: string;
  options: CookieOptions;
};
let capturedSetAll: ((pairs: CookiePair[]) => void) | undefined;
let lastResponse: { headers: { set: ReturnType<typeof vi.fn> }; cookies: { set: ReturnType<typeof vi.fn> } } | undefined;

vi.mock("next/server", () => ({
  NextResponse: {
    next: mocks.next,
    redirect: mocks.redirect,
  },
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: mocks.createServerClient,
}));

import { proxy, isPublicPath, isProtectedPath, cspPolicy } from "@/proxy";

function mockHeaders() {
  return { set: vi.fn() };
}

function mockResponse() {
  lastResponse = {
    headers: mockHeaders(),
    cookies: { set: vi.fn() },
  };
  return lastResponse;
}

function nextUrlFor(pathname: string) {
  const url = new URL(`http://localhost:3000${pathname}`);
  return {
    pathname: url.pathname,
    searchParams: url.searchParams,
    clone: () => new URL(url.toString()),
  };
}

function requestFor(pathname: string) {
  const cookieJar: { name: string; value: string }[] = [];
  return {
    headers: new Headers(),
    nextUrl: nextUrlFor(pathname),
    cookies: {
      getAll: () => cookieJar,
      get: (name: string) => cookieJar.find((cookie) => cookie.name === name),
      set: (name: string, value: string) => {
        const existing = cookieJar.find((cookie) => cookie.name === name);
        if (existing) existing.value = value;
        else cookieJar.push({ name, value });
      },
      toString: () => cookieJar.map(({ name, value }) => `${name}=${value}`).join("; "),
    },
  } as never;
}

function responseHeaderValue(name: string): string | undefined {
  const calls = lastResponse?.headers.set.mock.calls as unknown as [string, string][];
  return calls.find(([headerName]) => headerName.toLowerCase() === name.toLowerCase())?.[1];
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
  mocks.next.mockImplementation(() => mockResponse());
  mocks.redirect.mockImplementation((url: string | URL) => ({
    url,
    headers: mockHeaders(),
  }));
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  mocks.getSession.mockResolvedValue({ data: { session: null } });
  mocks.getClaims.mockResolvedValue({ data: null, error: null });
  mocks.signOut.mockResolvedValue({ error: null });
  mocks.createServerClient.mockImplementation(
    (
      _url: string,
      _key: string,
      options: { cookies?: { setAll?: (pairs: CookiePair[]) => void } },
    ) => {
      capturedSetAll = options?.cookies?.setAll;
      return {
        auth: {
          getUser: mocks.getUser,
          getSession: mocks.getSession,
          getClaims: mocks.getClaims,
          signOut: mocks.signOut,
        },
      };
    },
  );
});

afterEach(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.SESSION_MAX_AGE_HOURS;
  delete process.env.SESSION_IDLE_MINUTES;
  delete process.env.SESSION_MAX_AGE_DAYS;
  delete process.env.SESSION_IDLE_HOURS;
  delete process.env.SESSION_COOKIE_SECRET;
  vi.clearAllMocks();
});

describe("isPublicPath", () => {
  it.each([
    "/",
    "/login",
    "/signup",
    "/design",
    "/privacy",
    "/terms",
    "/help",
    "/auth/callback",
    "/auth/confirm",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
    "/api/health",
  ])("treats the intended route %s as public", (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  it("normalizes a trailing slash for canonical pages", () => {
    expect(isPublicPath("/login/")).toBe(true);
    expect(isPublicPath("/design///")).toBe(true);
  });

  it.each([
    "/design-editor",
    "/design-editor/settings",
    "/login-foo",
    "/login/secret",
    "/signup-extra",
    "/auth/callback/magic",
    "/auth/confirm/magic",
    "/overview",
    "/settings",
    "/reports",
    "/transactions",
    "/api/session/ping",
  ])("treats the lookalike route %s as NOT public", (path) => {
    expect(isPublicPath(path)).toBe(false);
  });
});

describe("isProtectedPath", () => {
  it.each([
    "/overview",
    "/transactions",
    "/income",
    "/expenses",
    "/reports",
    "/reports/export",
    "/insights",
    "/import",
    "/onboarding",
    "/settings",
    "/settings/categories",
    "/account",
    "/account/export",
    "/auth/mfa",
  ])("treats the app route %s as protected", (path) => {
    expect(isProtectedPath(path)).toBe(true);
  });

  it.each(["/design-editor", "/nonexistent", "/login-foo", "/", "/privacy", "/help"])(
    "leaves the unknown or public route %s unprotected",
    (path) => {
      expect(isProtectedPath(path)).toBe(false);
    },
  );

  it("normalizes a trailing slash", () => {
    expect(isProtectedPath("/overview/")).toBe(true);
    expect(isProtectedPath("/settings/categories/")).toBe(true);
  });
});

describe("cspPolicy", () => {
  const nonce = "abc123";

  it("locks the policy down to self with a nonce for scripts", () => {
    const policy = cspPolicy(nonce);
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain(`script-src 'self' 'nonce-${nonce}'`);
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("base-uri 'self'");
  });

  it("does not fall back to unsafe-inline/unsafe-eval for scripts", () => {
    const policy = cspPolicy(nonce);
    const scriptSrc = policy
      .split("; ")
      .find((directive) => directive.startsWith("script-src"));
    expect(scriptSrc).not.toContain("unsafe-inline");
    expect(scriptSrc).not.toContain("unsafe-eval");
  });

  it("upgrades insecure subresource requests (pairs with HSTS)", () => {
    expect(cspPolicy(nonce)).toContain("upgrade-insecure-requests");
  });

  it("uses the nonce it is given (per-request, never a constant)", () => {
    expect(cspPolicy("one")).not.toBe(cspPolicy("two"));
  });
});

describe("proxy() route gating", () => {
  it("forwards the production CSP nonce to Next and returns the same CSP", async () => {
    const env = process.env as { NODE_ENV?: string };
    const savedNodeEnv = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      await proxy(requestFor("/design"));

      const forwarded = mocks.next.mock.calls[0][0] as {
        request: { headers: Headers };
      };
      const requestNonce = forwarded.request.headers.get("x-nonce");
      const requestPolicy = forwarded.request.headers.get("Content-Security-Policy");

      expect(requestNonce).toBeTruthy();
      expect(requestPolicy).toBe(responseHeaderValue("Content-Security-Policy"));
      expect(requestNonce).toBe(responseHeaderValue("x-nonce"));
      expect(requestPolicy).toContain(`'nonce-${requestNonce}'`);
    } finally {
      env.NODE_ENV = savedNodeEnv;
    }
  });

  it("keeps CSP off the forwarded request and response outside production", async () => {
    const env = process.env as { NODE_ENV?: string };
    const savedNodeEnv = env.NODE_ENV;
    env.NODE_ENV = "development";
    try {
      await proxy(requestFor("/design"));

      const forwarded = mocks.next.mock.calls[0][0] as {
        request: { headers: Headers };
      };
      expect(forwarded.request.headers.get("Content-Security-Policy")).toBeNull();
      expect(forwarded.request.headers.get("x-nonce")).toBeNull();
      expect(responseHeaderValue("Content-Security-Policy")).toBeUndefined();
      expect(responseHeaderValue("x-nonce")).toBeUndefined();
    } finally {
      env.NODE_ENV = savedNodeEnv;
    }
  });

  it("serves a public page without a session", async () => {
    await proxy(requestFor("/design"));
    await proxy(requestFor("/help"));

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.next).toHaveBeenCalled();
  });

  it("serves the auth callback without a session", async () => {
    await proxy(requestFor("/auth/callback?code=abc"));

    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("serves the email confirmation screen without a session", async () => {
    await proxy(requestFor("/auth/confirm?token_hash=abc&type=recovery"));

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.next).toHaveBeenCalled();
  });

  it("serves forgot-password and reset-password without a session", async () => {
    await proxy(requestFor("/forgot-password"));
    await proxy(requestFor("/reset-password"));

    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("serves the verify-email screen without a session", async () => {
    await proxy(requestFor("/verify-email?email=a%40example.com"));

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.next).toHaveBeenCalled();
  });

  it("serves /api/health without touching Supabase auth (fast path)", async () => {
    await proxy(requestFor("/api/health"));

    expect(mocks.redirect).not.toHaveBeenCalled();
    // A monitor must get a truthful answer even during an auth incident.
    expect(mocks.createServerClient).not.toHaveBeenCalled();
    expect(mocks.getUser).not.toHaveBeenCalled();
  });

  it("lets an unknown lookalike path fall through so Next can 404 it", async () => {
    // Item 3 of the pre-launch UX pass: an unknown URL must not be funnelled
    // into /login. It renders (as a 404) instead of redirecting.
    await proxy(requestFor("/design-editor"));

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.next).toHaveBeenCalled();
  });

  it("still redirects an anonymous visitor of a known child route", async () => {
    await proxy(requestFor("/settings/categories"));

    expect(mocks.redirect).toHaveBeenCalledTimes(1);
    const dest = mocks.redirect.mock.calls[0][0].toString();
    expect(dest).toContain("/login");
    expect(dest).toContain("next=");
  });

  it("protects a real app route for anonymous visitors", async () => {
    await proxy(requestFor("/overview"));

    expect(mocks.redirect).toHaveBeenCalledTimes(1);
    expect(mocks.redirect.mock.calls[0][0].toString()).toContain("/login");
  });

  it("redirects an authenticated user away from /login to /overview", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "u-1" } } });

    await proxy(requestFor("/login"));

    expect(mocks.redirect).toHaveBeenCalledTimes(1);
    const dest = mocks.redirect.mock.calls[0][0].toString();
    expect(dest).toContain("/overview");
  });

  it("does not redirect a protected page for an authenticated user", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "u-1" } } });

    await proxy(requestFor("/transactions"));

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.next).toHaveBeenCalled();
  });

  it("accepts a fresh session without a last-seen cookie and initializes it", async () => {
    process.env.SESSION_COOKIE_SECRET = "test-session-cookie-secret";
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "demo-user", email: "demo@zooto.local" } },
    });
    mocks.getClaims.mockResolvedValue({
      data: { claims: { amr: [{ timestamp: Math.floor(Date.now() / 1000) }] } },
      error: null,
    });

    await proxy(requestFor("/overview"));

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.next).toHaveBeenCalled();
    expect(lastResponse?.cookies.set).toHaveBeenCalledWith(
      LAST_SEEN_COOKIE,
      expect.any(String),
      expect.objectContaining({ maxAge: expect.any(Number) }),
    );
  });
});

describe("proxy() MFA step-up gating", () => {
  /** Build a decodable JWT whose payload carries an `aal` claim. */
  function jwtWithAal(aal: string): string {
    const payload = Buffer.from(JSON.stringify({ aal })).toString("base64url");
    return `header.${payload}.signature`;
  }

  const verifiedTotp = { id: "f1", status: "verified", factor_type: "totp" };
  const unverifiedTotp = { id: "f2", status: "unverified", factor_type: "totp" };

  function signInWith(factors: unknown[], accessToken: string | null) {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "u-1", factors } } });
    mocks.getSession.mockResolvedValue({
      data: { session: accessToken ? { access_token: accessToken } : null },
    });
  }

  it("parks an aal1 session that has a verified factor on the MFA challenge", async () => {
    signInWith([verifiedTotp], jwtWithAal("aal1"));

    await proxy(requestFor("/transactions"));

    expect(mocks.redirect).toHaveBeenCalledTimes(1);
    const dest = mocks.redirect.mock.calls[0][0].toString();
    expect(dest).toContain("/auth/mfa");
    expect(dest).toContain("next=%2Ftransactions");
  });

  it("lets the MFA challenge page itself render at aal1", async () => {
    signInWith([verifiedTotp], jwtWithAal("aal1"));

    await proxy(requestFor("/auth/mfa"));

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.next).toHaveBeenCalled();
  });

  it("lets an aal2 session through to protected pages", async () => {
    signInWith([verifiedTotp], jwtWithAal("aal2"));

    await proxy(requestFor("/transactions"));

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.next).toHaveBeenCalled();
  });

  it("does not consult the session when there is no verified factor", async () => {
    signInWith([unverifiedTotp], null);

    await proxy(requestFor("/overview"));

    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("sends a stepped-up user away from /login to the app, not the challenge", async () => {
    signInWith([verifiedTotp], jwtWithAal("aal2"));

    await proxy(requestFor("/login"));

    expect(mocks.redirect).toHaveBeenCalledTimes(1);
    const dest = mocks.redirect.mock.calls[0][0].toString();
    expect(dest).toContain("/overview");
    expect(dest).not.toContain("/auth/mfa");
  });

  it("sends an un-stepped-up user away from /login to the challenge", async () => {
    signInWith([verifiedTotp], jwtWithAal("aal1"));

    await proxy(requestFor("/login"));

    expect(mocks.redirect).toHaveBeenCalledTimes(1);
    expect(mocks.redirect.mock.calls[0][0].toString()).toContain("/auth/mfa");
  });
});

describe("proxy() session cookie hardening", () => {
  const env = process.env as { NODE_ENV?: string };

  it("marks Supabase auth cookies httpOnly/SameSite=Lax/Path=/ and Secure in production", async () => {
    const savedNodeEnv = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      await proxy(requestFor("/overview"));

      expect(capturedSetAll).toBeDefined();
      capturedSetAll?.([{ name: "sb-token", value: "jwt", options: { path: "/" } }]);

      expect(lastResponse?.cookies.set).toHaveBeenCalledWith(
        "sb-token",
        "jwt",
        expect.objectContaining({
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          secure: true,
        }),
      );
      const forwarded = mocks.next.mock.calls.at(-1)?.[0] as {
        request: { headers: Headers };
      };
      expect(forwarded.request.headers.get("cookie")).toContain("sb-token=jwt");
    } finally {
      env.NODE_ENV = savedNodeEnv;
    }
  });

  it("keeps Secure off in development so localhost HTTP still works", async () => {
    const savedNodeEnv = env.NODE_ENV;
    env.NODE_ENV = "development";
    try {
      await proxy(requestFor("/overview"));

      capturedSetAll?.([{ name: "sb-token", value: "jwt", options: { path: "/" } }]);

      expect(lastResponse?.cookies.set).toHaveBeenCalledWith(
        "sb-token",
        "jwt",
        expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/", secure: false }),
      );
    } finally {
      env.NODE_ENV = savedNodeEnv;
    }
  });
});