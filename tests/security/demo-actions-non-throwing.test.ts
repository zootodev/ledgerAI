import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  requireWritableAuthContext: vi.fn(async () => {
    throw new Error("demo guard did not stop the action before auth context");
  }),
  requireAuthContext: vi.fn(async () => {
    throw new Error("demo guard did not stop the action before auth context");
  }),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/services/auth-context", () => ({
  requireWritableAuthContext: mocks.requireWritableAuthContext,
  requireAuthContext: mocks.requireAuthContext,
  AuthorizationError: class AuthorizationError extends Error {},
}));
vi.mock("@/lib/services/categories", () => ({
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  deleteCategory: vi.fn(),
}));
vi.mock("@/lib/services/accounts", () => ({
  createAccount: vi.fn(),
  updateAccount: vi.fn(),
  deleteAccount: vi.fn(),
}));
vi.mock("@/lib/services/auth", () => ({
  updateOwnProfile: vi.fn(),
  signOutEverywhere: vi.fn(),
}));
vi.mock("@/lib/auth/supabase", () => ({ getSupabaseServer: vi.fn() }));
vi.mock("@/lib/services/assistant-conversations", () => {
  class ConversationNotFoundError extends Error {}
  return {
    persistAssistantExchange: vi.fn(),
    findRecentOwnedExchanges: vi.fn(),
    deleteConversation: vi.fn(),
    deleteAllConversations: vi.fn(),
    ConversationNotFoundError,
  };
});

import {
  DEMO_UNAVAILABLE_MESSAGE,
  getConfiguredDemoEmail,
} from "@/lib/auth/demo";
import { createCategoryAction, deleteCategoryAction } from "@/lib/actions/categories";
import { createAccountAction, deleteAccountAction } from "@/lib/actions/accounts";
import { updateProfileAction } from "@/lib/actions/profile";
import { deleteConversationAction } from "@/lib/actions/assistant";
import { signOutEverywhereAction } from "@/lib/auth/actions";
import { confirmEmailAction } from "@/app/(auth)/auth/confirm/actions";
import { askV2Ask } from "@/app/ask-v2/actions";
import { askV2ResponseSchema } from "@/lib/ask-v2/contracts";

const DEMO_RESULT = {
  ok: false,
  reason: "demo",
  error: DEMO_UNAVAILABLE_MESSAGE,
};

function formData(): FormData {
  return new FormData();
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentUser.mockResolvedValue({
    id: "demo-user",
    email: getConfiguredDemoEmail(),
  });
});

describe("demo-blocked server actions", () => {
  it("returns the demo result instead of throwing for state-returning actions", async () => {
    await expect(createCategoryAction({}, formData())).resolves.toEqual(DEMO_RESULT);
    await expect(createAccountAction({}, formData())).resolves.toEqual(DEMO_RESULT);
    await expect(updateProfileAction({}, formData())).resolves.toEqual(DEMO_RESULT);
    await expect(deleteConversationAction("conv-1")).resolves.toEqual(DEMO_RESULT);
  });

  it("returns the demo result instead of throwing for void-shaped actions", async () => {
    await expect(deleteCategoryAction(formData())).resolves.toEqual(DEMO_RESULT);
    await expect(deleteAccountAction(formData())).resolves.toEqual(DEMO_RESULT);
    await expect(signOutEverywhereAction()).resolves.toEqual(DEMO_RESULT);
  });

  it("does not throw on the email confirmation action", async () => {
    await expect(confirmEmailAction(formData())).resolves.toEqual(DEMO_RESULT);
  });

  it("returns a schema-valid demo refusal from ask-v2 without invoking the engine", async () => {
    const response = await askV2Ask({ message: "How much did I spend?" });

    expect(response).toEqual({
      disposition: "unsupported",
      reason: "demo",
      text: DEMO_UNAVAILABLE_MESSAGE,
      conversationId: null,
    });
    expect(askV2ResponseSchema.parse(response)).toEqual(response);
  });

  it("never reaches auth context, revalidation, or redirect", async () => {
    await createCategoryAction({}, formData());
    await deleteAccountAction(formData());
    await signOutEverywhereAction();
    await askV2Ask({ message: "How much did I spend?" });

    expect(mocks.requireWritableAuthContext).not.toHaveBeenCalled();
    expect(mocks.requireAuthContext).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
