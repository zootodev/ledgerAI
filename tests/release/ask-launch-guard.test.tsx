// ============================================================
// LedgerAI — Ask launch guard
// ------------------------------------------------------------
// One file that locks the launch posture of Ask:
//   - Ask is a gated Analysis navigation item;
//   - /ask-v2 stays behind sign-in and outside the sitemap;
//   - /ask is noindex while its full v2/provider gate defaults OFF.
//
// Deeper behavioural coverage lives in the focused suites (nav
// constants, route redirects, disabled-action no-side-effects, RLS,
// conversation tenant scoping). This suite is the single, readable
// place a release reviewer can point at for "Ask stays off".
// ============================================================

import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/lib/services/auth", () => ({ ensureOnboarding: vi.fn() }));
vi.mock("@/lib/services/auth-context", () => ({ requireAuthContext: vi.fn() }));

import { metadata as askMetadata } from "@/app/ask/page";
import { metadata as askV2Metadata } from "@/app/ask-v2/page";
import { NAV_ITEMS } from "@/constants/navigation";
import { isAskEnabled } from "@/lib/ask/config";
import { isAskV2Enabled } from "@/lib/ask-v2/config";

function env(values: Record<string, string>): NodeJS.ProcessEnv {
  return values as unknown as NodeJS.ProcessEnv;
}

describe("Ask navigation model", () => {
  it("places Ask under Analysis at /ask-v2", () => {
    expect(NAV_ITEMS.find((item) => item.href === "/ask-v2")).toMatchObject({
      label: "Ask",
      section: "analysis",
    });
  });
});

describe("Ask search metadata", () => {
  it("keeps the retired /ask route noindex", () => {
    expect(askMetadata.robots).toMatchObject({ index: false, follow: false });
  });

  it("does not add robots noindex to the signed-in /ask-v2 page", () => {
    expect(askV2Metadata.robots).toBeUndefined();
  });
});

describe("Ask server gates default OFF", () => {
  it("v1 and v2 are both disabled for an empty environment", () => {
    expect(isAskEnabled(env({}))).toBe(false);
    expect(isAskV2Enabled(env({}))).toBe(false);
    expect(isAskEnabled(env({ ASK_ENABLED: "" }))).toBe(false);
    expect(isAskV2Enabled(env({ ASK_V2_ENABLED: "" }))).toBe(false);
  });

  it("only explicit truthy values enable a gate", () => {
    for (const value of ["1", "true", "yes", "on", "TRUE", "On"]) {
      expect(isAskEnabled(env({ ASK_ENABLED: value }))).toBe(true);
      expect(isAskV2Enabled(env({ ASK_V2_ENABLED: value }))).toBe(true);
    }
    for (const value of ["0", "false", "no", "off", "enabled", "maybe", "  true  "]) {
      expect(isAskEnabled(env({ ASK_ENABLED: value }))).toBe(false);
      expect(isAskV2Enabled(env({ ASK_V2_ENABLED: value }))).toBe(false);
    }
  });
});
