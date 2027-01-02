/**
 * Demo-mode helpers (server-only).
 *
 * The demo is a single shared, read-only account (Zooto Fashion Store) signed
 * in via /auth/demo. Authorization is based on the VERIFIED session identity
 * (email from the authenticated Supabase session), never a cookie.
 */
import { getCurrentUser, type SessionUser } from "@/lib/auth/server";
import { demoEmailFromEnv } from "@/lib/security/demo-seed";

export const DEMO_MODE_ENABLED_ENV = "DEMO_MODE_ENABLED";
export const DEMO_LOGIN_PASSWORD_ENV = "DEMO_LOGIN_PASSWORD";
export const DEMO_UNAVAILABLE_MESSAGE = "This action isn’t available in the demo.";

export class DemoModeError extends Error {
  constructor(message = "This action isn’t available in the demo.") {
    super(message);
    this.name = "DemoModeError";
  }
}

/** Normal, non-throwing result returned by demo-blocked server actions. */
export interface DemoBlockedResult {
  ok: false;
  reason: "demo";
  /** The usual demo notice, suitable for a form error or toast. */
  error: string;
}

export function demoBlockedResult(
  message = DEMO_UNAVAILABLE_MESSAGE,
): DemoBlockedResult {
  return { ok: false, reason: "demo", error: message };
}

/**
 * First-statement guard for mutating server actions. Returns the standard demo
 * result when the verified session is the demo account, or null to continue.
 * Unlike assertNotDemo() this never throws, so Next/Sentry never records an
 * expected demo refusal as an unhandled server-action crash.
 */
export async function demoGuardResult(
  message = DEMO_UNAVAILABLE_MESSAGE,
): Promise<DemoBlockedResult | null> {
  return (await isDemoSession()) ? demoBlockedResult(message) : null;
}

export function isDemoModeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[DEMO_MODE_ENABLED_ENV] === "true";
}

/** Configured demo account email (defaults to the seeded demo identity). */
export function getConfiguredDemoEmail(env: NodeJS.ProcessEnv = process.env): string {
  return demoEmailFromEnv(env);
}

export function isDemoEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === getConfiguredDemoEmail();
}

export function isDemoUser(user: Pick<SessionUser, "email"> | null | undefined): boolean {
  return isDemoEmail(user?.email ?? null);
}

/** Resolve the current session and report whether it is the demo account. */
export async function isDemoSession(): Promise<boolean> {
  const user = await getCurrentUser();
  return isDemoUser(user);
}

/** Return the verified demo status for navigation; unknown sessions fail closed. */
export async function getDemoNavigationState(): Promise<boolean | null> {
  const user = await getCurrentUser();
  return user ? isDemoUser(user) : null;
}

/**
 * Refuse demo sessions. Use in mutating server actions/routes that don't go
 * through requireWritableAuthContext(). Authorization is identity-based.
 */
export async function assertNotDemo(
  message = "This action isn’t available in the demo.",
): Promise<void> {
  if (await isDemoSession()) {
    throw new DemoModeError(message);
  }
}

/** Convenience: throw when the given session user is the demo account. */
export function assertUserNotDemo(
  user: Pick<SessionUser, "email"> | null | undefined,
  message = "This action isn’t available in the demo.",
): void {
  if (isDemoUser(user)) {
    throw new DemoModeError(message);
  }
}
