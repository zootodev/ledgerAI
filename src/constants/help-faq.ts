/**
 * Static copy for the public /help page. No data fetching, no DB access, no
 * configuration. Each answer is commented with the file(s) checked when it was
 * written so future copy edits can be verified against the implementation.
 *
 * `HELP_FAQ_GROUPS` is shown to signed-out and signed-in visitors.
 * `DEMO_HELP_FAQ_GROUPS` is shown in demo mode only: it contains no mention of
 * any action that is blocked in the demo (see src/lib/auth/demo.ts,
 * src/lib/services/auth-context.ts:182-192, src/app/import/page.tsx:38,
 * src/app/account/export/route.ts:24-26, src/components/settings/settings-shell.tsx:75-91).
 */

import { LEGAL_CONTACT_EMAIL } from "@/lib/legal/constants";

export interface HelpFaqItem {
  question: string;
  answer: string;
}

export interface HelpFaqGroup {
  title: string;
  items: HelpFaqItem[];
}

export const HELP_CONTACT_ANSWER = `Questions? Email ${LEGAL_CONTACT_EMAIL}. LedgerAI is a portfolio project, so replies aren't guaranteed.`;
// LEGAL_CONTACT_EMAIL: src/lib/legal/constants.ts:13-14 (Linked from
// src/components/marketing/legal-page.tsx:56-61 and src/app/terms/page.tsx:133-144).
// "No service level, availability, or support commitment": src/app/terms/page.tsx:20-28.

const GETTING_STARTED: HelpFaqGroup = {
  title: "Getting started",
  items: [
    {
      question: "Do I need to connect my bank account?",
      answer:
        "No — LedgerAI reads statement files you upload and cannot connect to your bank or move money.",
      // src/app/page.tsx:120, :269-271
    },
    {
      question: "How do I create an account?",
      answer:
        "Sign up with name, email, password and Terms/Privacy acceptance, confirm your email, then complete business setup at /onboarding.",
      // src/components/auth/signup-form.tsx:87-156; src/lib/auth/actions.ts:125-197;
      // src/app/(auth)/auth/confirm/page.tsx:13-69; src/app/onboarding/page.tsx:18-43
    },
    {
      question: "What does onboarding ask for?",
      answer:
        "Only your business name, business type and optional country, currency, size and goals; accounts and categories are managed separately in Settings.",
      // src/components/onboarding/onboarding-form.tsx:44-241;
      // src/lib/actions/onboarding.ts:28-80; src/lib/services/auth.ts:359-388
    },
    {
      question: "What if I haven't confirmed my email?",
      answer:
        "Sign-in redirects to /verify-email, where you can request another confirmation link.",
      // src/lib/auth/actions.ts:90-118; src/app/(auth)/verify-email/page.tsx:10-27;
      // src/components/auth/resend-verification-form.tsx:18-139
    },
    {
      question: "What if I forget my password?",
      answer:
        "Use Forgot password to get a reset email; a successful reset also signs out your other sessions.",
      // src/app/(auth)/forgot-password/page.tsx:10-14; src/lib/auth/actions.ts:206-251;
      // src/lib/services/auth.ts:218-239, :275-290
    },
  ],
};

const IMPORTING: HelpFaqGroup = {
  title: "Importing statements",
  items: [
    {
      question: "Which file types can I upload?",
      answer:
        ".csv, .xlsx (Excel or Google Sheets downloaded as .xlsx) and .pdf, up to 5 MB per file.",
      // src/components/import/import-wizard.tsx:707-710, :802-814;
      // src/lib/import/types.ts:12-13; src/lib/validation/import.ts:41-52
    },
    {
      question: "Which banks and fintechs are supported?",
      answer:
        "The uploader recognises Moniepoint, OPay, Kuda, GTBank and Access. For other banks, you can map the columns yourself if the export is a CSV, Excel or text PDF.",
      // src/components/import/import-wizard.tsx:785-789 (named banks);
      // src/lib/import/mapping.ts:17-102, :170-212 (header auto-detection and manual mapping);
      // src/lib/import/parse-pdf.ts:262-290 (PDF letterhead fingerprints)
    },
    {
      question: "What if my PDF is a scanned image?",
      answer:
        "There is no OCR — export a text PDF or CSV from your bank app instead.",
      // src/lib/import/parse-pdf.ts:968-976; docs/IMPORT_ENGINE.md:113-117
    },
    {
      question: "Can I fix the column mapping?",
      answer:
        "Yes — Step 2 lets you set date, description, amount or debit/credit and optional columns, and remembers your choices for that header layout in this browser.",
      // src/lib/import/mapping.ts:17-157; src/components/import/import-wizard.tsx:369-384, :594-603
    },
    {
      question: "What happens to duplicates and reconciliation mismatches?",
      answer:
        "Rows already in your ledger are fingerprinted and skipped by default, in-file duplicates are dropped, and a mismatch against printed header totals/counts must be acknowledged before commit.",
      // src/lib/import/dedupe.ts:34-120; src/lib/import/reconcile.ts:270-276;
      // src/lib/services/imports.ts:209-214, :294-323;
      // src/components/import/import-wizard.tsx:957-1002
    },
    {
      question: "Are internal transfers and POS settlements handled?",
      answer:
        "Mirrored sweeps, reversals and own-account transfers are detected before commit so they aren't double-counted as income or expenses.",
      // src/lib/import/transfers.ts:1-120; docs/IMPORT_ENGINE.md:140-161
    },
    {
      question: "Are my original statement files kept?",
      answer:
        "No — only parsed transactions and an import record (filename, file type, counts, status) are stored, not the uploaded file bytes.",
      // src/lib/services/imports.ts:386-409; prisma/schema.prisma:150-169;
      // src/components/import/import-wizard.tsx:1248
    },
    {
      question: "Can I review before committing?",
      answer:
        "Yes — Step 3 lets you select rows, set categories in bulk, leave unclear rows out, then commit selected rows in one all-or-nothing step.",
      // src/components/import/import-wizard.tsx:644-657, :1047-1107, :1171-1175;
      // src/lib/services/imports.ts:244-264
    },
  ],
};

const CATEGORIES: HelpFaqGroup = {
  title: "Categories and rules",
  items: [
    {
      question: "What categories are built in?",
      answer:
        "A set of built-in income and expense categories is provided automatically, including Sales, Services, Transportation, Utilities, Rent, Inventory and Other.",
      // src/lib/services/categories.ts:21-51, :60-90
    },
    {
      question: "Can I add my own categories?",
      answer:
        "Yes — create, rename or delete custom income/expense categories in Settings → Categories; built-in ones are read-only.",
      // src/components/settings/categories-manager.tsx:57-62, :84-99, :162-190;
      // src/lib/services/categories.ts:92-185; src/lib/validation/category.ts:3-17
    },
    {
      question: "How does automatic categorisation work?",
      answer:
        "Deterministic rules use the file's category, learned merchant/keyword rules, a Nigerian merchant dictionary and keyword rules; low-confidence suggestions land in the review queue.",
      // src/lib/import/categorize.ts:31-42, :92-191; src/lib/ai/rules.ts:25, :63-94;
      // src/lib/import/merchant-dictionary.ts:1-120; src/lib/services/review.ts:29, :47-56
    },
    {
      question: "How do learned rules work?",
      answer:
        "Correcting a category during import or review can create a merchant/keyword rule for your business, visible and deletable under Settings → Rules.",
      // src/lib/services/imports.ts:266-269, :413-423; src/lib/services/rules.ts:62-154;
      // src/components/settings/rules-manager.tsx:46-104
    },
  ],
};

const REPORTS: HelpFaqGroup = {
  title: "Reports, insights and CSV export",
  items: [
    {
      question: "What reports are available?",
      answer:
        "Six sections on /reports: Summary, Monthly profit & loss, Category breakdown, Income statement, Expense breakdown and Profit (P&L), with links through to matching transactions.",
      // src/app/reports/page.tsx:24-90; src/components/reports/report-sections.tsx:109-154, :243-657;
      // src/lib/services/reports.ts:90-120
    },
    {
      question: "Can I pick a date range and account?",
      answer:
        "Yes — Last 7/30/90 days, This month, This quarter, This year, All time or custom From/To dates, plus an account filter on /reports (/insights has a date range but no account filter).",
      // src/lib/analytics/range-preset.ts:40-51;
      // src/components/dashboard/analytics-range-control.tsx:135-206;
      // src/components/reports/reports-account-filter.tsx:18-69;
      // src/components/insights/insights-shell.tsx:56-63
    },
    {
      question: "How do I export a report?",
      answer:
        "Each report section has an Export CSV link for the current range and account, and Print / PDF uses your browser's print dialog.",
      // src/components/reports/report-sections.tsx:32-59;
      // src/app/reports/export/route.ts:22-124; src/components/reports/print-button.tsx:6-16
    },
    {
      question: "Are insights financial advice?",
      answer:
        "No — /insights figures are derived from your recorded transactions with change explanations, and are explicitly not accounting or tax advice.",
      // src/components/insights/insights-shell.tsx:117-120;
      // src/lib/finance/insights.ts:17-32; src/app/terms/page.tsx:46-56
    },
  ],
};

const SECURITY: HelpFaqGroup = {
  title: "Account security",
  items: [
    {
      question: "How do I turn on two-factor authentication?",
      answer:
        "In Settings → Security, enrol an authenticator app (TOTP QR code or manual key plus 6-digit code); once verified, sign-in requires that second factor.",
      // src/components/settings/security-settings.tsx:118-186;
      // src/lib/services/mfa.ts:62-165; src/lib/auth/mfa.ts:30-46; src/proxy.ts:270-303
    },
    {
      question: "What if I lose my authenticator?",
      answer: `LedgerAI doesn't issue recovery codes. Email ${LEGAL_CONTACT_EMAIL} from your account's email address and we can remove two-factor authentication so you can set it up again.`,
      // src/lib/services/mfa.ts (no recovery-code issuance);
      // src/lib/legal/constants.ts:13-14; src/components/auth/mfa-challenge-form.tsx
    },
    {
      question: "What are the password requirements?",
      answer:
        "10–128 characters, with common/guessable passwords and repeated or sequential patterns rejected.",
      // src/lib/validation/password.ts:13-14, :180-209;
      // src/lib/auth/actions.ts:137-140, :264-267
    },
    {
      question: "How do I sign out of all devices?",
      answer:
        "Settings → Security → \"Sign out of all devices\" revokes every active session for your account.",
      // src/components/settings/security-settings.tsx:189-223;
      // src/lib/auth/actions.ts:384-392; src/lib/services/auth.ts:182-196
    },
    {
      question: "When does my session expire?",
      answer:
        "For security, you're signed out automatically after 12 hours, and you may be signed out sooner if you're inactive.",
      // src/lib/auth/session-limits.ts:26-27; src/proxy.ts:136-174, :228-268;
      // src/components/auth/idle-session-guard.tsx:269-380
    },
    {
      question: "What does \"Sign out\" do?",
      answer:
        "It revokes your current session, clears session cookies and purges local import review caches from this browser.",
      // src/components/layout/header.tsx:26-33; src/lib/auth/actions.ts:199-204;
      // src/lib/services/auth.ts:176-180; src/lib/import/draft.ts
    },
  ],
};

const YOUR_DATA: HelpFaqGroup = {
  title: "Your data",
  items: [
    {
      question: "Where is my data stored and who can see it?",
      answer:
        "It's stored in Supabase Postgres, tied to your account, scoped to your business in the app and by row-level security, and never shared between businesses.",
      // src/app/privacy/page.tsx:77-97; SUPABASE_RLS.md;
      // src/lib/services/account.ts:55-75; src/app/reports/export/route.ts:72-91
    },
    {
      question: "How do I export all my data?",
      answer:
        "Settings → Account → Export my data downloads JSON (full structure) or one multi-section CSV with businesses, accounts, categories, transactions, imports, insights and rules.",
      // src/components/settings/account-settings.tsx:53-90;
      // src/app/account/export/route.ts:19-61; src/lib/services/account.ts:22-216
    },
    {
      question: "How do I delete my account?",
      answer:
        "Settings → Account → Delete my account, confirmed by typing DELETE, removes your application data and Supabase sign-in; backups may persist until they age out.",
      // src/components/settings/account-settings.tsx:92-141;
      // src/lib/auth/actions.ts:438-454; src/lib/services/account.ts:218-268;
      // src/app/privacy/page.tsx:140-151, :190-207; docs/BACKUPS.md:121-135
    },
    {
      question: "Is my data used for anything else?",
      answer:
        "No advertising identifiers and no selling or renting of personal data; Sentry diagnostics are scrubbed of identity and request contents.",
      // src/app/privacy/page.tsx:52-58, :114-126
    },
  ],
};

const ASK: HelpFaqGroup = {
  title: "Ask",
  items: [
    {
      question: "How does Ask work and what does it share?",
      answer:
        "Ask uses Groq to interpret questions and generate answers from your books. It shares your question and recent Ask messages after masking email addresses and runs of eight or more digits, plus totals and category names. The daily limit is 10 questions per business, with an overall daily cap.",
    },
  ],
};

const CONTACT: HelpFaqGroup = {
  title: "Contact",
  items: [
    {
      question: "How can I get in touch?",
      answer: HELP_CONTACT_ANSWER,
      // src/lib/legal/constants.ts:13-14; src/components/marketing/legal-page.tsx:56-61;
      // src/app/terms/page.tsx:20-28, :133-144
    },
  ],
};

const DEMO_MODE: HelpFaqGroup = {
  title: "Demo mode",
  items: [
    {
      question: "What am I looking at in the demo?",
      answer:
        "A shared, read-only sample business (Zooto Fashion Store); changes aren't saved and the demo is only available when demo mode is enabled.",
      // src/components/layout/demo-banner.tsx:10-20; src/lib/auth/demo.ts:4-6, :22-24;
      // src/lib/security/demo-seed.ts:8
    },
    {
      question: "What can I explore here?",
      answer:
        "You can browse the overview, transactions, reports (including CSV export), insights and read-only settings.",
      // src/app/overview/page.tsx; src/app/transactions/page.tsx;
      // src/app/reports/page.tsx; src/app/reports/export/route.ts:59-70;
      // src/app/insights/page.tsx; src/components/settings/settings-shell.tsx:75-91
    },
    {
      question: "Can I export a report from the demo?",
      answer:
        "Yes — each report section's Export CSV link works in the demo for the selected range and account.",
      // src/app/reports/export/route.ts:59-70; src/components/reports/report-sections.tsx:32-59
    },
    {
      question: "How do I get my own account?",
      answer:
        "Choose \"Create your own account\" in the demo banner, which signs out of the demo and takes you to /signup.",
      // src/components/layout/demo-banner.tsx:13-20; src/app/auth/demo/exit/route.ts:8-26
    },
  ],
};

/** Questions shown to signed-out and signed-in (non-demo) visitors. */
export const HELP_FAQ_GROUPS: HelpFaqGroup[] = [
  GETTING_STARTED,
  IMPORTING,
  CATEGORIES,
  REPORTS,
  ASK,
  SECURITY,
  YOUR_DATA,
  CONTACT,
];

/** Strictly demo-safe questions: nothing blocked in demo is mentioned. */
export const DEMO_HELP_FAQ_GROUPS: HelpFaqGroup[] = [
  DEMO_MODE,
  REPORTS,
  CONTACT,
];
