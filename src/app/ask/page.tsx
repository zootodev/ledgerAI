import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { isDemoSession } from "@/lib/auth/demo";
import { ensureOnboarding } from "@/lib/services/auth";
import { requireAuthContext } from "@/lib/services/auth-context";
import { isAskV2Available } from "@/lib/ask-v2/config";

export const metadata: Metadata = {
  // Ask is opt-in and disabled by default; when off the surface 404s with a
  // title that matches the global 404 page so bookmarks don't show a mismatched
  // product name in browser tabs.
  title: "Page not found",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AskPage() {
  // Demo visitors never see Ask, and the route performs no writes for them.
  if (await isDemoSession()) notFound();

  // Normal auth protection runs first — unfinished profiles still bounce to
  // /onboarding and signed-out visitors to /login.
  await ensureOnboarding();
  const ctx = await requireAuthContext().catch(() => null);
  if (!ctx) redirect("/login");
  if (ctx.isDemo || !isAskV2Available()) notFound();
  redirect("/ask-v2");
}
