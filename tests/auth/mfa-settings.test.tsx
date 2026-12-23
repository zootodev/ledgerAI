import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/auth/actions", () => ({
  verifyMfaAction: vi.fn(),
  signOutAction: vi.fn(),
  signOutEverywhereAction: vi.fn(),
  enrollMfaAction: vi.fn(),
  confirmMfaAction: vi.fn(),
  disableMfaAction: vi.fn(),
}));

import { MfaChallengeForm } from "@/components/auth/mfa-challenge-form";
import { SecuritySettings } from "@/components/settings/security-settings";
import { LEGAL_CONTACT_EMAIL } from "@/lib/legal/constants";

function html(element: React.ReactElement): string {
  return renderToStaticMarkup(element);
}

function visible(markup: string): string {
  return markup
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

describe("MfaChallengeForm", () => {
  const base = html(<MfaChallengeForm next="/transactions" email="a@example.com" />);

  it("labels the code input and accepts a one-time code", () => {
    expect(base).toContain("Authentication code");
    expect(base).toMatch(/autocomplete="one-time-code"/i);
    expect(base).toMatch(/inputmode="numeric"/i);
    expect(base).toMatch(/maxlength="6"/i);
  });

  it("carries the sanitized next target and offers a sign-out escape", () => {
    expect(base).toContain('value="/transactions"');
    expect(visible(base)).toContain("Sign out");
  });

  it("points a user who lost their device at the contact email, not a support inbox", () => {
    expect(visible(base)).toContain(
      `Lost your authenticator? Email ${LEGAL_CONTACT_EMAIL} from your account's email address.`,
    );
    expect(base).toContain(`href="mailto:${LEGAL_CONTACT_EMAIL}"`);
    expect(visible(base)).not.toContain("Contact support");
    expect(visible(base)).not.toContain("Keep your recovery codes");
  });

  it("shows the account being verified without exposing anything else", () => {
    expect(visible(base)).toContain("a@example.com");
  });
});

describe("SecuritySettings", () => {
  it("offers enrollment when 2FA is off", () => {
    const out = html(<SecuritySettings mfaEnabled={false} />);
    expect(visible(out)).toContain("Set up two-factor authentication");
    expect(visible(out)).toContain("currently off");
  });

  it("shows status and a code-confirmed disable form when 2FA is on", () => {
    const out = html(<SecuritySettings mfaEnabled factorName="My phone" />);
    expect(visible(out)).toContain("Two-factor authentication is on");
    expect(visible(out)).toContain("My phone");
    expect(visible(out)).toContain(
      "LedgerAI doesn't issue recovery codes, so turn on backup in your authenticator app before you rely on it.",
    );
    expect(visible(out)).not.toContain("Keep your recovery codes");
    expect(visible(out)).toContain("Turn off two-factor authentication");
    // Disabling always requires a current code.
    expect(out).toContain('name="code"');
    expect(out).toMatch(/autocomplete="one-time-code"/i);
  });

  it("offers a sign-out-of-all-devices control behind a confirmation step", () => {
    const out = html(<SecuritySettings mfaEnabled={false} />);
    expect(visible(out)).toContain("Sign out of all devices");

    const control = out.match(
      /<button[^>]*>[\s\S]*?Sign out of all devices[\s\S]*?<\/button>/,
    )?.[0];
    expect(control).toContain('type="button"');
  });
});
