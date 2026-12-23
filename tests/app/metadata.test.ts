import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Vitest does not run Next's font loader; the layout test only needs the
// variable name the loader exposes.
vi.mock("next/font/local", () => ({
  default: () => ({ variable: "--font-bricolage", className: "font-bricolage" }),
}));

import { config } from "@/proxy";
import manifest from "@/app/manifest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { metadata, viewport } from "@/app/layout";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal/constants";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p));

/** Parse a PNG's pixel dimensions straight from its IHDR chunk. */
function pngSize(buf: Buffer): { width: number; height: number } {
  const isPng =
    buf[0] === 0x89 &&
    buf.subarray(1, 4).toString("latin1") === "PNG" &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;
  if (!isPng) throw new Error("not a PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("app icons (file-based metadata)", () => {
  it("ships a scalable SVG brand mark in the brand colour", () => {
    const svg = read("src/app/icon.svg").toString("utf8");
    expect(svg).toContain("<svg");
    expect(svg).toContain("#1c4b36");
  });

  it("ships a favicon.ico containing 16, 32 and 48 px images", () => {
    const ico = read("src/app/favicon.ico");
    expect(ico.readUInt16LE(0)).toBe(0); // reserved
    expect(ico.readUInt16LE(2)).toBe(1); // type: icon
    expect(ico.readUInt16LE(4)).toBe(3); // image count
    const sizes = [0, 1, 2].map((i) => ico.readUInt8(6 + i * 16));
    expect(sizes).toEqual([16, 32, 48]);
  });

  it("ships an opaque 180x180 apple icon", () => {
    expect(pngSize(read("src/app/apple-icon.png"))).toEqual({ width: 180, height: 180 });
  });

  it("ships a 1200x630 opengraph image", () => {
    expect(pngSize(read("src/app/opengraph-image.png"))).toEqual({
      width: 1200,
      height: 630,
    });
  });

  it("ships 192/512 manifest icons (any + maskable)", () => {
    expect(pngSize(read("public/icon-192.png"))).toEqual({ width: 192, height: 192 });
    expect(pngSize(read("public/icon-512.png"))).toEqual({ width: 512, height: 512 });
    expect(pngSize(read("public/icon-maskable-192.png"))).toEqual({
      width: 192,
      height: 192,
    });
    expect(pngSize(read("public/icon-maskable-512.png"))).toEqual({
      width: 512,
      height: 512,
    });
  });
});

describe("web manifest", () => {
  it("names the app and pins the brand colours", () => {
    const m = manifest();
    expect(m.name).toBe("LedgerAI");
    expect(m.short_name).toBe("LedgerAI");
    expect(m.theme_color).toBe("#1c4b36");
    expect(m.background_color).toBe("#f4f0e7");
  });

  it("declares 192 and 512 icons, including a maskable one", () => {
    const icons = manifest().icons ?? [];
    const sizes = icons.map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
  });
});

describe("theme colour + CSP", () => {
  it("exposes the brand theme colour via the viewport export", () => {
    expect(viewport.themeColor).toBe("#1c4b36");
  });

  it("lets the browser load same-origin icons and the manifest", () => {
    // The proxy applies the CSP in production. Icons are images and the
    // manifest is fetched under manifest-src; both must be 'self'.
    const src = read("src/proxy.ts").toString("utf8");
    expect(src).toContain("img-src 'self' data: blob:");
    expect(src).toContain("manifest-src 'self'");
  });

  it("excludes static metadata assets (incl. .webmanifest) from cookie gating", () => {
    const regex = new RegExp(config.matcher[0]);
    // Static metadata assets bypass the proxy entirely.
    expect(regex.test("/manifest.webmanifest")).toBe(false);
    expect(regex.test("/icon.svg")).toBe(false);
    expect(regex.test("/apple-icon.png")).toBe(false);
    expect(regex.test("/favicon.ico")).toBe(false);
    // Crawler metadata must be reachable without a session.
    expect(regex.test("/robots.txt")).toBe(false);
    expect(regex.test("/sitemap.xml")).toBe(false);
    // Real app routes are still gated.
    expect(regex.test("/overview")).toBe(true);
  });
});

describe("robots.txt", () => {
  const r = robots();
  const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
  const asList = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value : value ? [value] : [];
  const allow = asList(rule.allow);
  const disallow = asList(rule.disallow);

  it("allows only the public marketing pages", () => {
    expect(allow).toEqual(expect.arrayContaining(["/", "/privacy", "/terms", "/help"]));
  });

  it("disallows the authenticated app, auth machinery and hidden surfaces", () => {
    expect(disallow).toEqual(
      expect.arrayContaining([
        "/api/",
        "/auth/",
        "/account/",
        "/overview",
        "/transactions",
        "/settings",
        "/ask",
        "/ask-v2",
        "/design",
      ]),
    );
  });

  it("advertises an absolute sitemap URL and host", () => {
    expect(r.sitemap).toMatch(/^https?:\/\/[^/]+\/sitemap\.xml$/);
    expect(r.host).toMatch(/^https?:\/\//);
  });
});

describe("sitemap.xml", () => {
  it("lists only the public, indexable pages", () => {
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(paths).toEqual(["/", "/privacy", "/terms", "/help"]);
  });

  it("uses absolute URLs and stamps the legal pages with their versions", () => {
    const entries = sitemap();
    for (const entry of entries) {
      expect(entry.url).toMatch(/^https?:\/\//);
    }
    const byPath = new Map(entries.map((e) => [new URL(e.url).pathname, e]));
    expect(byPath.get("/privacy")?.lastModified).toBe(PRIVACY_VERSION);
    expect(byPath.get("/terms")?.lastModified).toBe(TERMS_VERSION);
  });
});

describe("root metadata", () => {
  it("sets an absolute metadataBase so OG/sitemap URLs resolve", () => {
    expect(metadata.metadataBase).toBeInstanceOf(URL);
  });

  it("declares Open Graph and Twitter card defaults", () => {
    expect(metadata.openGraph).toMatchObject({ type: "website", siteName: "LedgerAI" });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
  });
});
