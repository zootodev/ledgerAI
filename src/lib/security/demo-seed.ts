/**
 * Demo-seed safety gate (SG1-01 remediation).
 *
 * The demo credential must never be hard-coded. Demo seeding requires an
 * explicit environment-specific opt-in; production seeding remains an
 * operator-run action and is never performed by the app.
 */
export const DEMO_EMAIL = "demo@zooto.local";
export const DEMO_ACCOUNT_EMAIL_ENV = "DEMO_ACCOUNT_EMAIL";
export const DEMO_PASSWORD_ENV = "SEED_DEMO_PASSWORD";

export interface DemoSeedGate {
  allowed: boolean;
  reason?: string;
}

/**
 * Seeding requires an EXPLICIT environment-specific opt-in:
 *   - production requires NODE_ENV=production and SEED_ALLOW=production;
 *   - all other environments require SEED_ALLOW=development.
 */
export type DemoSeedEnv = Record<string, string | undefined>;

export function demoSeedAllowed(env: DemoSeedEnv = process.env): DemoSeedGate {
  if (env.NODE_ENV === "production") {
    return env.SEED_ALLOW === "production"
      ? { allowed: true }
      : {
          allowed: false,
          reason: "Production demo seeding requires the explicit SEED_ALLOW=production opt-in.",
        };
  }
  if (env.SEED_ALLOW !== "development") {
    return {
      allowed: false,
      reason:
        "Demo seeding is opt-in: set SEED_ALLOW=development outside production. It will not seed by default.",
    };
  }
  return { allowed: true };
}

export function demoEmailFromEnv(env: DemoSeedEnv = process.env): string {
  const configured = env[DEMO_ACCOUNT_EMAIL_ENV]?.trim().toLowerCase();
  return configured || DEMO_EMAIL;
}

/**
 * Resolve the demo password from the environment. It is deliberately read at
 * runtime and never embedded in source; creating the demo auth user without it
 * is refused.
 */
export function demoPasswordFromEnv(env: DemoSeedEnv = process.env): string | null {
  const value = env[DEMO_PASSWORD_ENV];
  return value && value.length > 0 ? value : null;
}