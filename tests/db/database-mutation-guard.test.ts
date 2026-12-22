import { describe, expect, it } from "vitest";
import { databaseUrlIsLocal } from "./database-mutation-guard";

describe("databaseUrlIsLocal", () => {
  it("allows only PostgreSQL URLs using localhost or 127.0.0.1", () => {
    expect(databaseUrlIsLocal("postgresql://localhost:5432/ledgerai")).toBe(true);
    expect(databaseUrlIsLocal("postgres://127.0.0.1:5432/ledgerai")).toBe(true);
    expect(databaseUrlIsLocal("postgresql://[::1]:5432/ledgerai")).toBe(false);
  });

  it("rejects remote, malformed, missing, and non-PostgreSQL URLs", () => {
    expect(databaseUrlIsLocal("postgresql://db.example.invalid:5432/ledgerai")).toBe(false);
    expect(databaseUrlIsLocal("postgresql://localhost.evil.invalid/ledgerai")).toBe(false);
    expect(databaseUrlIsLocal("https://localhost/ledgerai")).toBe(false);
    expect(databaseUrlIsLocal("not a URL")).toBe(false);
    expect(databaseUrlIsLocal(undefined)).toBe(false);
  });
});
