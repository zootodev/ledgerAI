import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ensureOnboarding } from "@/lib/services/auth";
import { requireAuthContext, AuthorizationError } from "@/lib/services/auth-context";
import { signOutAction } from "@/lib/auth/actions";
import { getInsights } from "@/lib/services/insights";
import { analyticsQuerySchema, type AnalyticsQuery } from "@/lib/validation/index";
import { resolvePresetRange } from "@/lib/date-presets";
import { InsightsShell } from "@/components/insights/insights-shell";
import { AnalyticsRangeControl } from "@/components/dashboard/analytics-range-control";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Insights",
};

type InsightsSearchParams = Record<string, string | string[] | undefined>;

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<InsightsSearchParams>;
}) {
  await ensureOnboarding();

  const ctx = await requireAuthContext().catch(() => null);
  if (!ctx) redirect("/login");

  const raw = await searchParams;
  // One validated range drives the insights below; missing/invalid ranges
  // degrade to all time, mirroring the Overview page.
  const range = parseInsightsRange(raw);

  return (
    <Suspense
      fallback={
        <InsightsShell
          userEmail={ctx.user.email}
          businessName={ctx.business.name}
          currency={ctx.business.currency}
          demo={ctx.isDemo}
          insights={[]}
          rangeControl={
            <AnalyticsRangeControl from={range?.dateFrom} to={range?.dateTo} params={raw} />
          }
        >
          <div className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="grid gap-x-4 gap-y-2 px-4 py-4 sm:grid-cols-[2.25rem_minmax(0,1fr)]">
                <Skeleton className="h-3 w-5" height={12} />
                <div>
                  <Skeleton className="h-4 w-2/3" height={16} />
                  <Skeleton className="mt-2 h-3 w-full" height={12} />
                </div>
              </div>
            ))}
          </div>
        </InsightsShell>
      }
    >
      <InsightsLoader
        userName={ctx.user.name ?? undefined}
        userEmail={ctx.user.email}
        businessName={ctx.business.name}
        currency={ctx.business.currency}
        demo={ctx.isDemo}
        params={raw}
        range={range}
      />
    </Suspense>
  );
}

async function InsightsLoader({
  userName,
  userEmail,
  businessName,
  currency,
  demo,
  params,
  range,
}: {
  userName?: string;
  userEmail: string;
  businessName: string;
  currency: string;
  demo: boolean;
  params: InsightsSearchParams;
  range: AnalyticsQuery | undefined;
}) {
  let insights: Awaited<ReturnType<typeof getInsights>> = [];
  let error: string | null = null;

  try {
    insights = await getInsights(range ?? {});
  } catch (e) {
    // A vanished session means the login page should handle it, not an
    // error card. Anything else is logged for diagnostics but rendered as a
    // generic message: raw server/DB errors are never surfaced to the client.
    if (e instanceof AuthorizationError) redirect("/login");
    console.error("[insights] failed to compute insights", range ?? {}, e);
    error = "We couldn't compute your insights right now. Try again.";
  }

  return (
    <InsightsShell
      userName={userName}
      userEmail={userEmail}
      businessName={businessName}
      currency={currency}
      insights={insights}
      error={error}
      hasRange={Boolean(range?.dateFrom || range?.dateTo)}
      demo={demo}
      onSignOut={signOutAction}
      rangeControl={
        <AnalyticsRangeControl from={range?.dateFrom} to={range?.dateTo} params={params} />
      }
    />
  );
}

/** Extract a single string value from a search param entry. */
function singleParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * Validate/normalize the page range once. Missing or invalid ranges return
 * undefined (all time), matching the Overview behavior and picker presets.
 */
function parseInsightsRange(search: InsightsSearchParams): AnalyticsQuery | undefined {
  // Read explicit preset first (e.g. ?preset=last30), then fall back to from/to.
  const preset = singleParam(search.preset);
  if (preset) {
    const range = resolvePresetRange(preset);
    if (range) {
      const parsed = analyticsQuerySchema.safeParse(range);
      if (parsed.success) return parsed.data;
    }
  }

  const parsed = analyticsQuerySchema.safeParse({
    dateFrom: singleParam(search.from),
    dateTo: singleParam(search.to),
  });
  if (!parsed.success) return undefined;
  const { dateFrom, dateTo } = parsed.data;
  if (!dateFrom && !dateTo) return undefined;
  return { dateFrom, dateTo };
}