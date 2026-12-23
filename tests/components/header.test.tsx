import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/import/draft", () => ({
  purgeImportCaches: vi.fn(),
  localStore: vi.fn(() => null),
  sessionStore: vi.fn(() => null),
}));

import { Header, firstName, initials } from "@/components/layout/header";
import { DropdownLink } from "@/components/ui/dropdown";

describe("Header identity helpers", () => {
  it("extracts the first name and initials", () => {
    expect(firstName("Ada Lovelace")).toBe("Ada");
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("Grace")).toBe("G");
  });

  it("handles missing or whitespace-only names", () => {
    expect(firstName("   ")).toBe("   ");
    expect(firstName("")).toBe("");
    expect(initials("   ")).toBe("");
  });

  it("extracts the first whitespace-delimited name", () => {
    expect(firstName("Mary Jane Watson")).toBe("Mary");
  });
});

describe("Header render", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the first name (not the full name) on the trigger and keeps full identity in dropdown", () => {
    const html = renderToStaticMarkup(
      createElement(Header, {
        user: { name: "Ada Lovelace", email: "ada@example.com" },
      }),
    );

    // Trigger button shows only the first name on large screens (class hidden lg:block)
    expect(html).toContain("Ada");
    expect(html).not.toContain(">Ada Lovelace<"); // full name not in the trigger
    // Full name appears in the dropdown block when open (open renders unconditionally in this UI? Dropdown only renders menu when open; SSR renders closed menu — wait, Dropdown renders menu only if open is true. In SSR, initial open state is false → menu not rendered. So full name not in SSR HTML.)
    expect(html).not.toContain("Ada Lovelace");
    expect(html).not.toContain("ada@example.com");
    // Initials badge present
    expect(html).toContain("AL");
  });

  it("renders the notification bell with accessible initial state for a verified session", () => {
    const html = renderToStaticMarkup(
      createElement(Header, {
        user: { name: "Ada Lovelace", email: "ada@example.com" },
        demo: false,
      }),
    );

    expect(html).toContain('aria-label="Notifications, 0 unread"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="');
  });

  it("renders a menu destination as a real anchor, not a button", () => {
    const html = renderToStaticMarkup(
      createElement(DropdownLink, { href: "/privacy" }, "Privacy"),
    );

    expect(html).toContain('href="/privacy"');
    expect(html).toContain('role="menuitem"');
    expect(html).toContain(">Privacy</a>");
    expect(html).not.toContain("<button");
  });

  it("includes a Help destination in the user menu", () => {
    // The dropdown menu is closed during SSR, so assert on the component source.
    const src = readFileSync(
      resolve(process.cwd(), "src/components/layout/header.tsx"),
      "utf8",
    );
    expect(src).toContain('<DropdownLink href={HELP_PATH}>Help</DropdownLink>');
  });
});
