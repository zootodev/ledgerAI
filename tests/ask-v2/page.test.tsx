import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  ensureOnboarding: vi.fn().mockResolvedValue({ id: "user-1", email: "ada@example.com" }),
  requireAuthContext: vi.fn(),
  getAskV2DailyQuota: vi.fn(),
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/lib/services/auth", () => ({ ensureOnboarding: mocks.ensureOnboarding }));
vi.mock("@/lib/services/auth-context", () => ({
  requireAuthContext: mocks.requireAuthContext,
}));
vi.mock("@/lib/ask-v2/quota", () => ({
  getAskV2DailyQuota: mocks.getAskV2DailyQuota,
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}));

import AskV2Page, { metadata } from "@/app/ask-v2/page";
import { AskV2Chat } from "@/components/ask-v2/ask-v2-chat";

const ENV_KEYS = [
  "ASK_V2_ENABLED",
  "ASK_LLM_MODE",
  "AI_PROVIDER",
  "AI_API_KEY",
  "AI_MODEL",
] as const;
const ORIGINAL_ENV = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

const SESSION = {
  user: { id: "user-1", name: "Ada Lovelace", email: "ada@example.com" },
  business: { id: "biz-1", name: "Acme Studio", currency: "USD" },
  prisma: {},
  isDemo: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ASK_V2_ENABLED = "true";
  process.env.ASK_LLM_MODE = "canary";
  process.env.AI_PROVIDER = "groq";
  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "openai/gpt-oss-120b";
  mocks.ensureOnboarding.mockResolvedValue({ id: "user-1", email: "ada@example.com" });
  mocks.requireAuthContext.mockResolvedValue(SESSION);
  mocks.getAskV2DailyQuota.mockResolvedValue({
    allowed: true,
    questionsRemaining: 8,
    userCount: 2,
    globalCount: 2,
  });
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = ORIGINAL_ENV[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("AskV2Page", () => {
  it("uses the Ask title under the root LedgerAI metadata template", () => {
    expect(metadata.title).toBe("Ask");
  });

  it("renders Ask with the verified session and current daily quota", async () => {
    const page = await AskV2Page();

    expect(page.type).toBe(AskV2Chat);
    expect(page.props).toMatchObject({
      userName: "Ada Lovelace",
      userEmail: "ada@example.com",
      businessName: "Acme Studio",
      currency: "USD",
      questionsRemaining: 8,
    });
    expect(mocks.getAskV2DailyQuota).toHaveBeenCalledWith({}, "biz-1");
  });

  it("404s when the v2 flag is off", async () => {
    process.env.ASK_V2_ENABLED = "false";

    await expect(AskV2Page()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalledOnce();
  });

  it("404s unless a provider and non-off mode are configured", async () => {
    process.env.AI_API_KEY = "";

    await expect(AskV2Page()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalledOnce();
  });

  it("rejects demo sessions", async () => {
    mocks.requireAuthContext.mockResolvedValue({ ...SESSION, isDemo: true });

    await expect(AskV2Page()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.getAskV2DailyQuota).not.toHaveBeenCalled();
  });

  it("redirects signed-out visitors to login", async () => {
    mocks.requireAuthContext.mockRejectedValue(new Error("You must be signed in."));

    await expect(AskV2Page()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });

  it("renders fail-closed quota state if the count query fails", async () => {
    mocks.getAskV2DailyQuota.mockRejectedValue(new Error("database unavailable"));

    const page = await AskV2Page();

    expect(page.props.questionsRemaining).toBe(0);
    expect(page.props.quotaUnavailable).toBe(true);
  });
});
