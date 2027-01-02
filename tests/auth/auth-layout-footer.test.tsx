import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import AuthLayout from "@/app/(auth)/layout";

describe("auth layout footer", () => {
  it("separates the copyright year from the brand name", () => {
    const html = renderToStaticMarkup(<AuthLayout>{null}</AuthLayout>);
    const year = new Date().getFullYear();

    expect(html).toContain(`<span>© ${year} LedgerAI</span>`);
    expect(html).not.toContain(`© ${year}LedgerAI`);
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
  });
});
