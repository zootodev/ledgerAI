import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isDemoSession: vi.fn(),
  ensureOnboarding: vi.fn(),
  requireAuthContext: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/lib/auth/demo", () => ({ isDemoSession: mocks.isDemoSession }));
vi.mock("@/lib/services/auth", () => ({ ensureOnboarding: mocks.ensureOnboarding }));
vi.mock("@/lib/services/auth-context", () => ({
  requireAuthContext: mocks.requireAuthContext,
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}));

import AskPage from "@/app/ask/page";

const ENV_KEYS = [
  "ASK_V2_ENABLED",
  "ASK_LLM_MODE",
  "AI_PROVIDER",
  "AI_API_KEY",
  "AI_MODEL",
] as const;
const ORIGINAL_ENV = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ASK_V2_ENABLED = "true";
  process.env.ASK_LLM_MODE = "canary";
  process.env.AI_PROVIDER = "groq";
  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "test-model";
  mocks.isDemoSession.mockResolvedValue(false);
  mocks.ensureOnboarding.mockResolvedValue(undefined);
  mocks.requireAuthContext.mockResolvedValue({ isDemo: false });
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = ORIGINAL_ENV[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("/ask retirement", () => {
  it("redirects authenticated non-demo visitors when v2 is available", async () => {
    await expect(AskPage()).rejects.toThrow("NEXT_REDIRECT:/ask-v2");
    expect(mocks.redirect).toHaveBeenCalledWith("/ask-v2");
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it("returns 404 when the v2/provider gate is off", async () => {
    process.env.AI_API_KEY = "";

    await expect(AskPage()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalledOnce();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
