import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ensureOnboarding } from "@/lib/services/auth";
import { requireAuthContext } from "@/lib/services/auth-context";
import { isAskV2Available } from "@/lib/ask-v2/config";
import { AskV2Chat } from "@/components/ask-v2/ask-v2-chat";
import { signOutAction } from "@/lib/auth/actions";
import { getAskV2DailyQuota } from "@/lib/ask-v2/quota";

export const metadata: Metadata = {
  title: "Ask LedgerAI",
  // Hidden surface: keep it out of search indexes along with the 404.
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AskV2Page() {
  await ensureOnboarding();
  const ctx = await requireAuthContext().catch(() => null);
  if (!ctx) redirect("/login");
  if (ctx.isDemo || !isAskV2Available()) notFound();

  let questionsRemaining = 0;
  let quotaUnavailable = false;
  try {
    const quota = await getAskV2DailyQuota(ctx.prisma, ctx.business.id);
    questionsRemaining = quota.questionsRemaining;
  } catch (error) {
    quotaUnavailable = true;
    console.error("[ask-v2] daily quota check failed", {
      error: error instanceof Error ? error.name : "unknown",
    });
  }

  return (
    <AskV2Chat
      userName={ctx.user.name ?? undefined}
      userEmail={ctx.user.email ?? ""}
      businessName={ctx.business.name}
      currency={ctx.business.currency}
      questionsRemaining={questionsRemaining}
      quotaUnavailable={quotaUnavailable}
      onSignOut={signOutAction}
    />
  );
}
