import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";
import { Accordion } from "@/components/ui/accordion";
import { DEMO_HELP_FAQ_GROUPS, HELP_FAQ_GROUPS } from "@/constants/help-faq";
import { isDemoSession } from "@/lib/auth/demo";

export const metadata: Metadata = {
  title: "Help",
  description:
    "Answers about getting started, importing statements, categories, reports, CSV export, demo mode, account security and your data in LedgerAI.",
};

/**
 * Public, static Help/FAQ page (no DB queries or configuration reads beyond
 * the session identity used to choose the demo-safe question set). Demo mode
 * is identified from the verified session, never a client cookie, and shows
 * only DEMO_HELP_FAQ_GROUPS so nothing blocked in demo is mentioned.
 */
export default async function HelpPage() {
  const demo = await isDemoSession().catch(() => false);
  const groups = demo ? DEMO_HELP_FAQ_GROUPS : HELP_FAQ_GROUPS;

  return (
    <LegalPage title="Help" showHelpLink={false}>
      <div className="space-y-8">
        <p>
          Short answers to the questions we hear most often. For the full details
          on how your data is handled, read the{" "}
          <a
            href="/privacy"
            className="font-medium text-brand underline underline-offset-4"
          >
            privacy notice
          </a>
          .
        </p>

        {groups.map((group, groupIndex) => (
          <section key={group.title} className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">
              {group.title}
            </h2>
            <Accordion
              type="multiple"
              defaultOpen={`${groupIndex}-0`}
              items={group.items.map((item, itemIndex) => ({
                value: `${groupIndex}-${itemIndex}`,
                title: item.question,
                children: item.answer,
              }))}
            />
          </section>
        ))}
      </div>
    </LegalPage>
  );
}
