import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEMO_EMAIL,
  DEMO_ACCOUNT_EMAIL_ENV,
  DEMO_PASSWORD_ENV,
  demoEmailFromEnv,
  demoPasswordFromEnv,
  demoSeedAllowed,
} from "@/lib/security/demo-seed";
import {
  DEMO_TRANSACTIONS,
  expandDemoTransactions,
} from "@/lib/security/demo-transactions";
import { computeSummary } from "@/lib/finance/engine";

describe("demoSeedAllowed (SG1-01 gate)", () => {
  it("requires the production-specific opt-in under NODE_ENV=production", () => {
    expect(demoSeedAllowed({ NODE_ENV: "production", SEED_ALLOW: "development" }).allowed).toBe(
      false,
    );
    expect(demoSeedAllowed({ NODE_ENV: "production" }).allowed).toBe(false);
    expect(demoSeedAllowed({ NODE_ENV: "production", SEED_ALLOW: "production" }).allowed).toBe(
      true,
    );
  });

  it("is opt-in: refuses without an explicit SEED_ALLOW=development", () => {
    expect(demoSeedAllowed({ NODE_ENV: "development" }).allowed).toBe(false);
    expect(demoSeedAllowed({}).allowed).toBe(false);
    expect(demoSeedAllowed({ NODE_ENV: "give-me-data" }).allowed).toBe(false);
  });

  it("refuses unknown seed intents", () => {
    expect(demoSeedAllowed({ SEED_ALLOW: "staging" }).allowed).toBe(false);
    expect(demoSeedAllowed({ SEED_ALLOW: "production", NODE_ENV: "test" }).allowed).toBe(false);
  });

  describe("demoEmailFromEnv", () => {
    it("uses the stable demo email by default and normalises overrides", () => {
      expect(demoEmailFromEnv({})).toBe(DEMO_EMAIL);
      expect(demoEmailFromEnv({ [DEMO_ACCOUNT_EMAIL_ENV]: "  DEMO@example.com " })).toBe(
        "demo@example.com",
      );
    });
  });

  it("allows only an explicit development intent", () => {
    expect(demoSeedAllowed({ NODE_ENV: "test", SEED_ALLOW: "development" }).allowed).toBe(true);
    expect(demoSeedAllowed({ SEED_ALLOW: "development" }).allowed).toBe(true);
  });
});

describe("demoPasswordFromEnv", () => {
  it("uses the stable demo tenant email", () => {
    expect(DEMO_EMAIL).toBe("demo@zooto.local");
  });

  it("returns null when unset or empty", () => {
    expect(demoPasswordFromEnv({})).toBeNull();
    expect(demoPasswordFromEnv({ SEED_DEMO_PASSWORD: "" })).toBeNull();
    expect(demoPasswordFromEnv({ SEED_DEMO_PASSWORD: "   " })).toBe("   ");
  });

  it("returns the runtime-provided value when present", () => {
    const value = "runtime-provided-dev-password";
    expect(demoPasswordFromEnv({ [DEMO_PASSWORD_ENV]: value })).toBe(value);
  });
});

describe("prisma/seed.ts guard", () => {
  const seedSource = readFileSync(join(process.cwd(), "prisma", "seed.ts"), "utf8");

  it("does not embed any credential in source", () => {
    expect(seedSource).not.toMatch(/Demo@Zooto/);
    expect(seedSource).not.toMatch(/DEMO_PASSWORD\s*=\s*["']/);
  });

  it("reads the demo password from the environment at runtime", () => {
    expect(seedSource).toContain(DEMO_PASSWORD_ENV);
    expect(seedSource).toContain("demoPasswordFromEnv(process.env)");
  });

  it("enforces the development-only gate before any seeding happens", () => {
    const gateIndex = seedSource.indexOf("demoSeedAllowed(process.env)");
    const createUserIndex = seedSource.indexOf("admin.auth.admin.createUser");
    const lookupsIndex = seedSource.indexOf("admin.auth.admin.listUsers");
    expect(gateIndex).toBeGreaterThan(-1);
    expect(gateIndex).toBeLessThan(lookupsIndex);
    expect(gateIndex).toBeLessThan(createUserIndex);
  });

  it("never prints the password", () => {
    const passwordLabelLines = seedSource
      .split(/\r?\n/)
      .filter((line) => line.includes("Sign-in pass"));
    expect(passwordLabelLines.length).toBeGreaterThan(0);
    for (const line of passwordLabelLines) {
      expect(line).toMatch(/\$\{DEMO_PASSWORD_ENV\}/);
      expect(line).not.toMatch(/\$\{demoPassword\}|\$\{password\}/i);
    }
    expect(seedSource).not.toMatch(/DEMO_PASSWORD\b[^\n]*\$\{/);
  });

  it("targets the configured demo tenant identifier", () => {
    expect(seedSource).toContain("demoEmailFromEnv(process.env)");
  });

  it("uses Prisma's seed-argument separator in the reset instructions", () => {
    const readme = readFileSync(join(process.cwd(), "README.md"), "utf8");

    expect(seedSource).toContain("npm run db:seed -- -- --reset");
    expect(readme).toContain("npm run db:seed -- -- --reset");
    expect(seedSource).not.toContain("npm run db:seed -- --reset");
    expect(readme).not.toContain("npm run db:seed -- --reset");
  });
});

describe("expandDemoTransactions", () => {
  const templates = [
    { date: "2026-06-03", description: "CUSTOMER PAYMENT - DRESS", amount: "45000.00" },
    { date: "2026-06-03", description: "CUSTOMER PAYMENT - DRESS ORDER", amount: "45000.00" },
    {
      date: "2026-06-08",
      description: "STORE SNACKS - STAFF",
      amount: "4500.00",
      aiConfidence: "0.3200",
    },
    { date: "2026-07-11", description: "MTN DATA", amount: "5500.00" },
    { date: "2026-06-30", description: "MONTH END POS", amount: "12000.00" },
    { date: "2026-08-26", description: "CUSTOMER PAYMENT - SUIT", amount: "54000.00" },
  ];

  it("covers the six full months and current month-to-date without future dates", () => {
    const now = new Date("2027-01-15T12:00:00Z");
    const expanded = expandDemoTransactions(templates, now);
    const months = [...new Set(expanded.map((transaction) => transaction.date.slice(0, 7)))];

    expect(months).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
    expect(expanded.every((transaction) => transaction.date <= "2027-01-15")).toBe(true);
    expect(expanded.some((transaction) => transaction.date === "2027-01-03")).toBe(true);
  });

  it("keeps the near-duplicate pair and low-confidence sample in generated months", () => {
    const expanded = expandDemoTransactions(templates, new Date("2027-01-15T12:00:00Z"));
    const julyPair = expanded.filter((transaction) => transaction.date === "2026-07-03");

    expect(julyPair.map((transaction) => transaction.description)).toEqual([
      "CUSTOMER PAYMENT - DRESS",
      "CUSTOMER PAYMENT - DRESS ORDER",
    ]);
    expect(expanded.some((transaction) => transaction.aiConfidence === "0.3200")).toBe(true);
  });

  it("includes a clamped month-end transaction when that day has arrived", () => {
    const expanded = expandDemoTransactions(templates, new Date("2027-02-28T12:00:00Z"));
    expect(
      expanded.some(
        (transaction) =>
          transaction.description === "MONTH END POS" && transaction.date === "2027-02-28",
      ),
    ).toBe(true);
  });

  it("seeds a profitable, varied rolling demo while retaining review examples", () => {
    const now = new Date("2026-12-22T12:00:00Z");
    const expanded = expandDemoTransactions(DEMO_TRANSACTIONS, now);
    const summarize = (rows: typeof expanded) =>
      computeSummary(
        rows.map((row) => ({
          type: row.type,
          amount: Number(row.amount),
        })),
      );
    const byMonth = new Map<string, typeof expanded>();
    for (const transaction of expanded) {
      const month = transaction.date.slice(0, 7);
      const rows = byMonth.get(month) ?? [];
      rows.push(transaction);
      byMonth.set(month, rows);
    }

    const monthlySummaries = [...byMonth.values()].map(summarize);
    const last90Start = new Date(now);
    last90Start.setUTCDate(last90Start.getUTCDate() - 89);
    const previous90End = new Date(last90Start);
    previous90End.setUTCDate(previous90End.getUTCDate() - 1);
    const previous90Start = new Date(previous90End);
    previous90Start.setUTCDate(previous90Start.getUTCDate() - 89);
    const dateKey = (date: Date) => date.toISOString().slice(0, 10);
    const last90 = expanded.filter(
      (row) => row.date >= dateKey(last90Start) && row.date <= dateKey(now),
    );
    const previous90 = expanded.filter(
      (row) => row.date >= dateKey(previous90Start) && row.date <= dateKey(previous90End),
    );

    expect(
      monthlySummaries.filter((summary) => summary.netProfit > 0).length,
    ).toBeGreaterThanOrEqual(5);
    expect(summarize(expanded).netProfit).toBeGreaterThan(0);
    expect(summarize(last90).netProfit).toBeGreaterThan(0);
    expect(summarize(last90).expenses).not.toBe(summarize(previous90).expenses);
    expect(new Set(monthlySummaries.map((summary) => summary.revenue)).size).toBeGreaterThan(1);
    expect(new Set(monthlySummaries.map((summary) => summary.expenses)).size).toBeGreaterThan(1);
    expect(
      expanded.filter((row) => Number(row.aiConfidence) < 0.6).length,
    ).toBeGreaterThanOrEqual(3);

    const duplicateDay = expanded.filter(
      (row) =>
        row.date === "2026-06-03" &&
        row.description.startsWith("CUSTOMER PAYMENT - DRESS"),
    );
    expect(duplicateDay).toHaveLength(2);
  });
});