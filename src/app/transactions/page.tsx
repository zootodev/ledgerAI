import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ensureOnboarding } from "@/lib/services/auth";
import { requireAuthContext } from "@/lib/services/auth-context";
import { signOutAction } from "@/lib/auth/actions";
import { listTransactions, listAccounts, listCategories } from "@/lib/services";
import { transactionListQuerySchema } from "@/lib/validation/transaction";
import { resolveAccountScope, urlWithoutAccountId } from "@/lib/validation/account-scope";
import { TransactionsView } from "@/components/transactions/transactions-view";
import { summarizeTransactionLoads } from "@/components/transactions/transactions-load-state";
import type { TransactionListQuery } from "@/lib/validation/transaction";

export const metadata: Metadata = {
  title: "Transactions",
};

type SearchParamValue = string | string[] | undefined;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, SearchParamValue>>;
}) {
  await ensureOnboarding();

  const ctx = await requireAuthContext().catch(() => null);
  if (!ctx) redirect("/login");

  const sp = await searchParams;
  const raw: Record<string, string> = {};
  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === "string" && value !== "") raw[key] = value;
  }
  // Malformed query strings must not 500 the page — fall back to a clean
  // default list (page 1, newest first) instead.
  const queryParsed = transactionListQuerySchema.safeParse(raw);
  let params: TransactionListQuery = queryParsed.success
    ? queryParsed.data
    : transactionListQuerySchema.parse({});

  // ?status=review is an alias for lowConfidence=1 (AI confidence below the
  // review threshold). Only canonicalize when a client explicitly asks for it.
  if (raw.status === "review") {
    params = { ...params, lowConfidence: "1" };
  }

  // Load every panel independently so one failure still renders an error
  // panel (with retry) instead of a white-screen page error.
  const [txs, accounts, categories] = await Promise.allSettled([
    listTransactions(params),
    listAccounts(),
    listCategories(),
  ]);

  const result =
    txs.status === "fulfilled"
      ? txs.value
      : {
          items: [],
          total: 0,
          page: 1,
          pageSize: 20,
          pages: 1,
          totals: { income: 0, expense: 0, net: 0, transfer: 0 },
        };
  const accountList = accounts.status === "fulfilled" ? accounts.value : [];
  const { loadError, accountsError, categoriesError } = summarizeTransactionLoads(txs, accounts, categories);
  if (txs.status === "rejected") console.error("[transactions] list failed", txs.reason);
  if (accounts.status === "rejected") console.error("[transactions] accounts failed", accounts.reason);
  if (categories.status === "rejected") console.error("[transactions] categories failed", categories.reason);

  // Account filter: only an account the session business owns is honored. A
  // repeated, malformed, or foreign id is rejected SAFELY by removing it from
  // the URL (preserving every other filter, e.g. the date range), so the
  // address bar and the rendered list always agree — matching Reports. When the
  // account list itself failed to load we cannot verify ownership and leave the
  // (businessId-bounded) query untouched; the view surfaces a retry instead.
  if (accounts.status === "fulfilled" && sp.accountId !== undefined) {
    const scope = resolveAccountScope(
      sp.accountId,
      accountList.map((a) => a.id),
    );
    if (scope.rejected) {
      redirect(urlWithoutAccountId("/transactions", sp));
    }
  }

  return (
    <TransactionsView
      result={result}
      params={params}
      accounts={accountList}
      categories={categories.status === "fulfilled" ? categories.value : []}
      loadError={loadError}
      accountsError={accountsError}
      categoriesError={categoriesError}
      currency={ctx.business.currency}
      title="Transactions"
      userName={ctx.user.name ?? undefined}
      userEmail={ctx.user.email}
      businessName={ctx.business.name}
      demo={ctx.isDemo}

      onSignOut={signOutAction}
    />
  );
}