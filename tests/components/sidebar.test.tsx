import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ usePathname: () => "/reports" }));

import { Sidebar } from "@/components/layout/sidebar";

describe("Sidebar", () => {
  it("hides Import and Ask on the demo's first render", () => {
    const html = renderToStaticMarkup(<Sidebar demo />);

    expect(html).not.toContain('href="/import"');
    expect(html).not.toContain('href="/ask');
    expect(html).not.toContain("Import");
    expect(html).not.toContain("Ask");
  });

  it("fails closed while the session state is unknown", () => {
    const html = renderToStaticMarkup(<Sidebar demo={null} />);

    expect(html).not.toContain('href="/import"');
    expect(html).not.toContain('href="/ask');
  });

  it("shows Import for a verified normal session and keeps Ask hidden", () => {
    const html = renderToStaticMarkup(<Sidebar demo={false} />);

    for (const label of ["Overview", "Transactions", "Reports", "Import", "Settings"]) {
      expect(html).toContain(`>${label}<`);
    }
    expect(html).not.toContain('href="/ask');
    expect(html).not.toContain("Ask");
  });
});
