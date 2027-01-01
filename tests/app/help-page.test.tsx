import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const demoMocks = vi.hoisted(() => ({
  isDemoSession: vi.fn<() => Promise<boolean>>(),
}));

vi.mock("@/lib/auth/demo", () => ({
  isDemoSession: demoMocks.isDemoSession,
}));

import HelpPage from "@/app/help/page";
import {
  DEMO_HELP_FAQ_GROUPS,
  HELP_CONTACT_ANSWER,
  HELP_FAQ_GROUPS,
  type HelpFaqGroup,
} from "@/constants/help-faq";
import { isProtectedPath, isPublicPath } from "@/lib/auth/routes";
import { HELP_PATH, LEGAL_CONTACT_EMAIL } from "@/lib/legal/constants";

function visible(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function allText(groups: HelpFaqGroup[]): string {
  return groups
    .flatMap((group) => [group.title, ...group.items.flatMap((i) => [i.question, i.answer])])
    .join("\n");
}

/** Questions/answers only shown outside demo mode. */
function demoExcludedText(): string {
  const demoText = allText(DEMO_HELP_FAQ_GROUPS);
  return allText(HELP_FAQ_GROUPS)
    .split("\n")
    .filter((line) => !demoText.includes(line))
    .join("\n");
}

beforeEach(() => {
  vi.clearAllMocks();
  demoMocks.isDemoSession.mockResolvedValue(false);
});

describe("Help page", () => {
  it("renders the full grouped FAQ for signed-out and signed-in visitors", async () => {
    const html = renderToStaticMarkup(await HelpPage());
    const copy = visible(html);

    expect(html).toContain("<h1");
    expect(copy).toContain("Help");
    for (const group of HELP_FAQ_GROUPS) {
      expect(copy).toContain(group.title);
      for (const item of group.items) {
        expect(copy).toContain(item.question);
      }
    }
    // The first item in each group is open by default, including Contact.
    expect(copy).toContain(HELP_CONTACT_ANSWER);
    expect(html).toContain('aria-expanded="true"');
    // The Help footer does not link back to itself.
    expect(html).not.toContain(`href="${HELP_PATH}"`);
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
    expect(demoMocks.isDemoSession).toHaveBeenCalledTimes(1);
  });

  it("uses the approved contact, sessions, categories and banks copy", () => {
    const copy = allText(HELP_FAQ_GROUPS);

    expect(copy).toContain(LEGAL_CONTACT_EMAIL);
    expect(copy).toContain(
      `Questions? Email ${LEGAL_CONTACT_EMAIL}. LedgerAI is a portfolio project, so replies aren't guaranteed.`,
    );
    expect(copy).toContain(
      "For security, you're signed out automatically after 12 hours, and you may be signed out sooner if you're inactive.",
    );
    expect(copy).toContain(
      "The uploader recognises Moniepoint, OPay, Kuda, GTBank and Access. For other banks, you can map the columns yourself if the export is a CSV, Excel or text PDF.",
    );
    expect(copy).toContain(
      "A set of built-in income and expense categories is provided automatically",
    );

    // Explicitly omitted or avoided copy.
    expect(copy).toContain("What if I lose my authenticator?");
    expect(copy).toContain(
      `LedgerAI doesn't issue recovery codes. Email ${LEGAL_CONTACT_EMAIL} from your account's email address and we can remove two-factor authentication so you can set it up again.`,
    );
    expect(copy).not.toContain("Keep your recovery codes");
    expect(copy.toLowerCase()).not.toContain("contact support");
    expect(copy).not.toContain("30 minutes");
    expect(copy).not.toContain("30-minute");
    expect(copy).not.toMatch(/\b29\b/);
    for (const bank of ["Zenith", "UBA", "First Bank", "PalmPay"]) {
      expect(copy).not.toContain(bank);
    }
    expect(copy).toContain("Ask");
    expect(copy).toContain("Groq");
    expect(copy.toLowerCase()).not.toContain("chat");
  });

  it("shows only DEMO_HELP_FAQ_GROUPS in demo mode, with no mention of blocked features", async () => {
    demoMocks.isDemoSession.mockResolvedValue(true);
    const html = renderToStaticMarkup(await HelpPage());
    const copy = visible(html);

    for (const group of DEMO_HELP_FAQ_GROUPS) {
      expect(copy).toContain(group.title);
      for (const item of group.items) {
        expect(copy).toContain(item.question);
      }
    }
    expect(copy).toContain(HELP_CONTACT_ANSWER);
    expect(copy).toContain("Zooto Fashion Store");

    // No question or answer that only belongs to the non-demo set is rendered.
    for (const line of demoExcludedText().split("\n")) {
      expect(copy).not.toContain(line);
    }
    for (const blocked of [
      "/import",
      "/account/export",
      "Settings → Categories",
      "Settings → Security",
      "Sign out of all devices",
      "Delete my account",
      "two-factor authentication",
      "What if I lose my authenticator?",
      "Ask",
    ]) {
      expect(copy).not.toContain(blocked);
    }
    expect(copy.toLowerCase()).not.toContain("recovery code");
    expect(copy.toLowerCase()).not.toContain("contact support");
  });

  it("is a public, non-protected route", () => {
    expect(isPublicPath(HELP_PATH)).toBe(true);
    expect(isPublicPath(`${HELP_PATH}/`)).toBe(true);
    expect(isProtectedPath(HELP_PATH)).toBe(false);
  });
});
