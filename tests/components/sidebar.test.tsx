import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ usePathname: () => "/reports" }));

import { Sidebar } from "@/components/layout/sidebar";
import { AskV2AvailabilityProvider } from "@/components/layout/ask-v2-availability";

function renderSidebar(demo: boolean | null, askAvailable: boolean) {
  return renderToStaticMarkup(
    <AskV2AvailabilityProvider available={askAvailable}>
      <Sidebar demo={demo} />
    </AskV2AvailabilityProvider>,
  );
}

describe("Sidebar", () => {
  it("hides Import and Ask in demo even when the Ask gate is on", () => {
    const html = renderSidebar(true, true);

    expect(html).not.toContain('href="/import"');
    expect(html).not.toContain('href="/ask');
    expect(html).not.toContain("Import");
    expect(html).not.toContain("Ask");
  });

  it("fails closed while the session state is unknown", () => {
    const html = renderSidebar(null, true);

    expect(html).not.toContain('href="/import"');
    expect(html).not.toContain('href="/ask');
  });

  it("shows Ask under Analysis for an available normal session", () => {
    const html = renderSidebar(false, true);

    for (const label of ["Overview", "Transactions", "Reports", "Ask", "Import", "Settings"]) {
      expect(html).toContain(`>${label}<`);
    }
    expect(html).toContain('href="/ask-v2"');
  });

  it("hides Ask when the server-side gate is off", () => {
    const html = renderSidebar(false, false);

    expect(html).not.toContain('href="/ask');
    expect(html).not.toContain("Ask");
  });
});
