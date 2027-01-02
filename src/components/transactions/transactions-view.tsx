"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  FileUp,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  DataTable,
  type Column,
  type SortState,
} from "@/components/ui/data-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { useToast } from "@/components/ui/use-toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  showActionFailureNotice,
  showDemoActionNotice,
} from "@/components/ui/demo-action-notice";
import { TransactionForm, type TransactionFormValues } from "@/components/transactions/transaction-form";
import {
  deleteTransactionAction,
  confirmTransactionCategoryAction,
  setTransactionCategoryAction,
  type TransactionActionState,
} from "@/lib/actions/transactions";
import { REVIEW_THRESHOLD } from "@/lib/ai/rules";
import { formatAmount, majorAmount } from "@/lib/finance/engine";
import { cn } from "@/lib/utils/cn";
import { formatIsoDate } from "@/lib/utils/dates";
import { TRANSACTION_TYPE_LABELS, TRANSACTION_TYPES } from "@/lib/validation/transaction";
import type { ListTransactionsResult, TransactionServiceData } from "@/lib/services/transactions";
import type { AccountServiceData } from "@/lib/services/accounts";
import type { CategoryServiceData } from "@/lib/services/categories";
import type { TransactionListQuery } from "@/lib/validation/transaction";

export interface TransactionsViewProps {
  result: ListTransactionsResult;
  params: TransactionListQuery;
  accounts: AccountServiceData[];
  categories: CategoryServiceData[];
  /** Sets an error panel in place of the table (with a working retry). */
  loadError?: string | null;
  /** Transactions loaded but the supporting account list failed. */
  accountsError?: string | null;
  /** Transactions loaded but the supporting category list failed. */
  categoriesError?: string | null;
  currency: string;
  title: string;
  /** Locks the list to a single transaction type (income/expense pages). */
  lockedType?: "income" | "expense";
  userName?: string;
  userEmail: string;
  businessName: string;
  onSignOut?: () => void;
  /** Show the read-only demo banner. */
  demo?: boolean | null;
}

const typeTone: Record<string, "success" | "danger" | "default"> = {
  income: "success",
  expense: "danger",
  transfer: "default",
};

/**
 * Confidence at or above this lands a suggestion outside the Review queue.
 * Derived from the same constant the categorization + review queries use, so
 * the badge can never claim a different threshold than the engine.
 */
const REVIEW_PERCENT = Math.round(REVIEW_THRESHOLD * 100);

/** Shown once below the transaction list — not per-row. */
const CONFIDENCE_LEGEND = `How sure LedgerAI is about the category. Below ${REVIEW_PERCENT}% goes to Review.`;

/** Categorization match score, e.g. "92% match". Unknown when null. */
function aiConfidenceBadge(confidence: number): React.ReactNode {
  const pct = Math.round(confidence * 100);
  const tone: "success" | "warning" | "danger" =
    confidence >= REVIEW_THRESHOLD
      ? "success"
      : confidence >= 0.4
        ? "warning"
        : "danger";
  return (
    <Badge tone={tone}>
      {pct}% match
    </Badge>
  );
}

export function TransactionsView({
  result,
  params,
  accounts,
  categories,
  loadError,
  accountsError,
  categoriesError,
  currency,
  title,
  lockedType,
  userName,
  userEmail,
  businessName,
  onSignOut,
  demo = null,
}: TransactionsViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const toast = useToast();

  const [searchText, setSearchText] = React.useState(params.q ?? params.search ?? "");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TransactionFormValues | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<TransactionServiceData | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const accountsById = React.useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );
  const categoriesById = React.useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  // The category filter only ever lists categories that can actually apply to
  // the rows on screen: the locked type on /income and /expenses, or the type
  // the user selected on /transactions. Transfers have no categories, so the
  // filter stays unfiltered for them. A category that is already selected is
  // always kept so the control never appears to drop the active filter.
  const categoryFilterType =
    lockedType ??
    (params.type === "income" || params.type === "expense" ? params.type : undefined);
  const categoryOptions = React.useMemo(() => {
    if (!categoryFilterType) return categories;
    const matching = categories.filter((c) => c.type === categoryFilterType);
    const selected = params.categoryId
      ? categories.find((c) => c.id === params.categoryId)
      : undefined;
    if (selected && !matching.some((c) => c.id === selected.id)) {
      matching.push(selected);
    }
    return matching;
  }, [categories, categoryFilterType, params.categoryId]);

  const loadErrorTitle =
    lockedType === "income"
      ? "Couldn't load income"
      : lockedType === "expense"
        ? "Couldn't load expenses"
        : "Couldn't load transactions";

  const hasFilters = Boolean(
    params.q ||
      params.search ||
      (!lockedType && params.type) ||
      params.accountId ||
      params.categoryId ||
      params.importId ||
      params.dateFrom ||
      params.dateTo ||
      params.uncategorized ||
      params.lowConfidence ||
      params.status === "review",
  );

  // Whether the business has any accounts to filter or label rows with. When
  // it has none, the Account control/column are dropped (a column of empty
  // cells helps no one) and a hint points to where accounts are created.
  const hasAccounts = accounts.length > 0;

  // Partial-failure state: the list loaded, but support data (accounts /
  // categories) did not. The table stays visible with safe placeholders, plus
  // a non-blocking warning and a retry that re-runs the server load.
  const supportError =
    !loadError && (accountsError || categoriesError)
      ? {
          title:
            accountsError && categoriesError
              ? "Some details couldn't be loaded"
              : accountsError
                ? "Account details couldn't be loaded"
                : "Category details couldn't be loaded",
          detail:
            accountsError && categoriesError
              ? "Your transactions are shown, but account names, category names and the filters are unavailable until you retry."
              : accountsError
                ? "Your transactions are shown, but account names and the account filter are unavailable until you retry."
                : "Your transactions are shown, but category names and the category filter are unavailable until you retry.",
        }
      : null;

  /** Push a query-patch onto the URL, keeping the other current filters. */
  const push = React.useCallback(
    (patch: Record<string, string | undefined>, resetPage = true) => {
      const next = new URLSearchParams();
      for (const [k, v] of Object.entries(params) as [string, unknown][]) {
        if (v !== undefined && v !== null && v !== "") next.set(k, String(v));
      }
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === "") next.delete(k);
        else next.set(k, v);
      }
      if (resetPage) next.set("page", "1");
      const qs = next.toString();
      startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname));
    },
    [params, pathname, router],
  );

  // Debounced free-text search: typing writes ?q= into the URL after a short
  // pause so the server re-filters without a submit. The input stays mounted
  // and controlled, so its value never reverts mid-typing.
  const activeSearch = params.q ?? params.search ?? "";
  React.useEffect(() => {
    const next = searchText.trim();
    if (next === activeSearch) return;
    const id = window.setTimeout(() => {
      push({ q: next || undefined, search: undefined });
    }, 300);
    return () => window.clearTimeout(id);
  }, [searchText, activeSearch, push]);

  const handleSort = (key: string, direction: "asc" | "desc") => {
    push({ sortBy: key, sortDir: direction });
  };

  const handlePageChange = (page: number) => {
    push({ page: String(page) }, false);
  };

  const openCreate = () => {
    if (demo) return;
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (tx: TransactionServiceData) => {
    if (demo) return;
    setEditing({
      id: tx.id,
      date: tx.date,
      description: tx.description,
      amount: tx.amount,
      type: tx.type,
      accountId: tx.accountId ?? "",
      categoryId: tx.categoryId ?? "",
      reference: tx.reference ?? "",
      notes: tx.notes ?? "",
    });
    setFormOpen(true);
  };

  const handleSaved = () => {
    setFormOpen(false);
    toast.success({
      title: editing ? "Transaction updated" : "Transaction added",
    });
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const fd = new FormData();
      fd.set("id", deleteTarget.id);
      const result = await deleteTransactionAction(fd);
      if (result?.reason === "demo") {
        showDemoActionNotice(result);
        return;
      }
      setDeleteTarget(null);
      toast.success({ title: "Transaction deleted" });
      router.refresh();
    } catch (e) {
      toast.error({
        title: "Delete failed",
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setDeleting(false);
    }
  };

  // Review queue (?lowConfidence=1, aliased from ?status=review): each row
  // gets an inline Accept (keeps the suggested category, confirms the row)
  // and a category-only dropdown — correcting a suggestion must not require
  // opening the full edit dialog.
  const reviewMode = Boolean(params.lowConfidence);
  const [reviewPendingId, setReviewPendingId] = React.useState<string | null>(null);

  const runReviewAction = async (
    tx: TransactionServiceData,
    successTitle: string,
    run: (fd: FormData) => Promise<TransactionActionState>,
  ) => {
    setReviewPendingId(tx.id);
    try {
      const fd = new FormData();
      fd.set("id", tx.id);
      const res = await run(fd);
      if (res.ok) {
        toast.success({ title: successTitle });
        router.refresh();
      } else {
        showActionFailureNotice(
          res,
          "Couldn't update the category",
          "Please try again.",
        );
      }
    } catch (e) {
      toast.error({
        title: "Couldn't update the category",
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setReviewPendingId(null);
    }
  };

  const handleAcceptSuggestion = (tx: TransactionServiceData) =>
    runReviewAction(tx, "Suggestion accepted", confirmTransactionCategoryAction);

  const handleSetCategory = (tx: TransactionServiceData, categoryId: string) =>
    runReviewAction(tx, "Category updated", (fd) => {
      fd.set("categoryId", categoryId);
      return setTransactionCategoryAction(fd);
    });

  const renderAmount = (tx: TransactionServiceData) => {
    const value = majorAmount(tx.amount);
    const formatted = formatAmount(value, currency);
    if (tx.type === "income") return <span className="font-medium tabular-nums text-success">+{formatted}</span>;
    if (tx.type === "expense") return <span className="font-medium tabular-nums text-danger">−{formatted}</span>;
    return <span className="font-medium tabular-nums text-secondary">{formatted}</span>;
  };

  // Below md the table becomes stacked card rows: description + signed amount
  // on the first line, then date · category · AI confidence · ref. Tapping the
  // row runs the same openEdit action as a table row.
  const renderMobileRow = (tx: TransactionServiceData) => {
    const category = tx.categoryId ? categoriesById.get(tx.categoryId) : undefined;
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-3">
          <p className="line-clamp-2 min-w-0 flex-1 break-words text-sm font-medium text-foreground">
            {tx.description}
          </p>
          <div className="shrink-0 pt-0.5 text-sm">{renderAmount(tx)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
          <span className="whitespace-nowrap tabular-nums">{formatIsoDate(tx.date)}</span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 break-words">{category?.name ?? "Uncategorised"}</span>
          {tx.aiConfidence !== null && (
            <>
              <span aria-hidden="true">·</span>
              {aiConfidenceBadge(tx.aiConfidence)}
            </>
          )}
          {tx.reference && (
            <>
              <span aria-hidden="true">·</span>
              <span className="min-w-0 break-words">Ref: {tx.reference}</span>
            </>
          )}
        </div>
      </div>
    );
  };

  const columns: Column<TransactionServiceData>[] = [
    {
      key: "date",
      header: "Date",
      sortValue: (t) => t.date,
      className: "min-w-32",
      headerClassName: "min-w-32",
      cell: (t) => (
        <span className="whitespace-nowrap tabular-nums">{formatIsoDate(t.date)}</span>
      ),
    },
    {
      key: "description",
      header: "Description",
      sortValue: (t) => t.description.toLowerCase(),
      className: "min-w-56",
      headerClassName: "min-w-56",
      cell: (t) => (
        <div>
          <p
            id={`tx-${t.id}-description`}
            className="font-medium text-foreground"
          >
            {t.description}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {t.aiConfidence !== null && aiConfidenceBadge(t.aiConfidence)}
            {t.reference && (
              <span className="text-xs text-muted">Ref: {t.reference}</span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      className: "min-w-32",
      headerClassName: "min-w-32",
      cell: (t) => {
        const c = t.categoryId ? categoriesById.get(t.categoryId) : undefined;
        if (!reviewMode || demo) {
          return c ? (
            <Badge tone={c.type === "income" ? "brand" : "info"}>{c.name}</Badge>
          ) : (
            <span className="text-muted">Uncategorised</span>
          );
        }
        // Review mode: the category is editable inline. Only categories that
        // can apply to this row's type are offered (transfers have none).
        const rowCategories = categories.filter((cat) => cat.type === t.type);
        if (c && !rowCategories.some((cat) => cat.id === c.id)) rowCategories.push(c);
        const busy = reviewPendingId === t.id;
        return (
          <div className="flex flex-col gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Select
              value={t.categoryId ?? ""}
              aria-label={`Category for ${t.description}`}
              className="w-36"
              disabled={busy}
              onChange={(e) => handleSetCategory(t, e.target.value)}
            >
              <option value="">Uncategorised</option>
              {rowCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
            {t.categoryId !== null && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => handleAcceptSuggestion(t)}
              >
                Accept
              </Button>
            )}
          </div>
        );
      },
    },
    ...(hasAccounts
      ? [
          {
            key: "account",
            header: "Account",
            className: "min-w-32",
            headerClassName: "min-w-32",
            cell: (t: TransactionServiceData) => {
              const a = t.accountId ? accountsById.get(t.accountId) : undefined;
              return a ? (
                <span className="text-secondary">{a.name}</span>
              ) : (
                <span className="text-muted">No account</span>
              );
            },
          } satisfies Column<TransactionServiceData>,
        ]
      : []),
    {
      key: "type",
      header: "Type",
      className: "min-w-24",
      headerClassName: "min-w-24",
      cell: (t) => (
        <Badge tone={typeTone[t.type]}>
          {TRANSACTION_TYPE_LABELS[t.type]}
        </Badge>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      sortValue: (t) => Number(t.amount),
      className: "min-w-28",
      headerClassName: "min-w-28",
      cell: renderAmount,
    },
    ...(demo
      ? []
      : [
          {
            key: "actions",
            header: "",
            align: "right",
            className: "min-w-24",
            headerClassName: "min-w-24",
            cell: (t: TransactionServiceData) => (
              <div
                className="inline-flex items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Edit"
                  aria-describedby={`tx-${t.id}-description`}
                  onClick={() => openEdit(t)}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete"
                  aria-describedby={`tx-${t.id}-description`}
                  onClick={() => setDeleteTarget(t)}
                >
                  <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
                </Button>
              </div>
            ),
          } satisfies Column<TransactionServiceData>,
        ]),
  ];

  const currentSort: SortState = {
    key: params.sortBy,
    direction: params.sortDir,
  };

  // /income and /expenses are single-type lists: the opposite type's total
  // there is always zero after the locked filter, so each page shows only its
  // own total plus the net instead of an "Income +₦0.00" tile.
  const showIncomeTile = lockedType !== "expense";
  const showExpenseTile = lockedType !== "income";
  const tileCount = Number(showIncomeTile) + Number(showExpenseTile) + 1;

  return (
    <AppShell
      onSignOut={onSignOut}
      demo={demo}
      header={{
        title,
        user: userName ? { name: userName, email: userEmail } : null,
      }}
    >
      <div className="mx-auto min-w-0 max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {lockedType ? TRANSACTION_TYPE_LABELS[lockedType] : "All transactions"}
            </h1>
            <p className="mt-1 text-muted">
              {loadError
                ? "Your records couldn't be loaded."
                : `${result.total} ${result.total === 1 ? "record" : "records"} · ${businessName}`}
            </p>
          </div>
          {!demo && (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              Add transaction
            </Button>
          )}
        </div>

        {!loadError && (
          <div className="space-y-1.5">
            {hasFilters && (
              <p className="text-xs text-muted">Totals for the current filters</p>
            )}
            <div className="overflow-hidden rounded-card border border-border bg-surface">
              <div
                className={cn(
                  "grid gap-px bg-border",
                  tileCount === 3 ? "grid-cols-3" : "grid-cols-2",
                )}
              >
                {showIncomeTile && (
                  <div className="min-w-0 bg-surface px-3 py-2.5 sm:px-4">
                    <p className="text-xs text-muted">Money in</p>
                    <p className="mt-0.5 break-words text-sm font-semibold tabular-nums text-success sm:text-base">
                      +{formatAmount(result.totals.income, currency)}
                    </p>
                  </div>
                )}
                {showExpenseTile && (
                  <div className="min-w-0 bg-surface px-3 py-2.5 sm:px-4">
                    <p className="text-xs text-muted">Money out</p>
                    <p className="mt-0.5 break-words text-sm font-semibold tabular-nums text-danger sm:text-base">
                      −{formatAmount(result.totals.expense, currency)}
                    </p>
                  </div>
                )}
                <div className="min-w-0 bg-surface px-3 py-2.5 sm:px-4">
                  <p className="text-xs text-muted">Net</p>
                  <p className="mt-0.5 break-words text-sm font-semibold tabular-nums text-secondary sm:text-base">
                    {result.totals.net < 0 ? "−" : ""}
                    {formatAmount(Math.abs(result.totals.net), currency)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {!hasAccounts && !accountsError && !loadError && (
          <p className="text-sm text-muted">
            No accounts yet.{" "}
            <Link href="/settings/accounts" className="text-brand underline-offset-4 hover:underline">
              Add an account
            </Link>{" "}
            to tag transactions and filter by account.
          </p>
        )}

        {supportError && (
          <Alert tone="warning" title={supportError.title}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{supportError.detail}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.refresh()}
              >
                Try again
              </Button>
            </div>
          </Alert>
        )}

        {(params.uncategorized || params.lowConfidence) && (
          <Alert tone="info" title="Showing rows that need a category">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {params.uncategorized && params.lowConfidence
                  ? "These rows have no category or a weak match."
                  : params.uncategorized
                    ? "These rows have no category yet."
                    : "These rows were tagged automatically, but the match was weak. Accept the suggestion or pick another category, and the row leaves Review."}
                {" "}
                {CONFIDENCE_LEGEND}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  push({ uncategorized: undefined, lowConfidence: undefined })
                }
              >
                Show all
              </Button>
            </div>
          </Alert>
        )}

        <Card className="overflow-hidden">
          <div className="flex w-full flex-wrap items-start gap-3 border-b border-border px-4 py-3">
            <form
              className="flex w-full flex-wrap items-start gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                push({ q: searchText.trim() || undefined, search: undefined });
              }}
            >
              <label className="flex min-w-[200px] flex-col gap-1.5">
                <span className="text-xs text-muted">
                  Search
                </span>
                <Input
                  type="search"
                  placeholder="Search descriptions…"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  className="w-56"
                  leftIcon={<Search className="h-4 w-4" />}
                />
              </label>
              {!lockedType && (
                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-xs text-muted">
                    Type
                  </span>
                  <Select
                    value={params.type ?? ""}
                    onChange={(e) =>
                      push({ type: e.target.value || undefined })
                    }
                    className="w-36"
                    aria-label="Filter by type"
                  >
                    <option value="">All types</option>
                    {TRANSACTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {TRANSACTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              {hasAccounts && (
                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-xs text-muted">
                    Account
                  </span>
                  <Select
                    value={params.accountId ?? ""}
                    onChange={(e) =>
                      push({ accountId: e.target.value || undefined })
                    }
                    className="w-44"
                    aria-label="Filter by account"
                  >
                    <option value="">All accounts</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-xs text-muted">
                  Category
                </span>
                <Select
                  value={params.categoryId ?? ""}
                  onChange={(e) =>
                    push({ categoryId: e.target.value || undefined })
                  }
                  className="w-40"
                  aria-label="Filter by category"
                >
                  <option value="">All categories</option>
                  {categoryOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:flex sm:items-end">
                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-xs text-muted">
                    From
                  </span>
                  <DateField
                    value={params.dateFrom}
                    onIsoChange={(iso) => push({ dateFrom: iso || undefined })}
                    className="sm:w-40"
                  />
                </label>
                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-xs text-muted">
                    To
                  </span>
                  <DateField
                    value={params.dateTo}
                    onIsoChange={(iso) => push({ dateTo: iso || undefined })}
                    className="sm:w-40"
                  />
                </label>
              </div>
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchText("");
                    push({
                      q: undefined,
                      search: undefined,
                      type: undefined,
                      accountId: undefined,
                      categoryId: undefined,
                      importId: undefined,
                      dateFrom: undefined,
                      dateTo: undefined,
                      uncategorized: undefined,
                      lowConfidence: undefined,
                      status: undefined,
                    });
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                  Clear
                </Button>
              )}
            </form>
          </div>

          <DataTable
            columns={columns}
            data={result.items}
            rowKey={(t) => t.id}
            sort={currentSort}
            onSort={handleSort}
            pagination={{
              page: result.page,
              pageSize: result.pageSize,
              total: result.total,
              onPageChange: handlePageChange,
            }}
            loading={isPending}
            onRowClick={openEdit}
            mobileRow={renderMobileRow}
            error={
              loadError ? (
                <ErrorState
                  title={loadErrorTitle}
                  description={loadError}
                  onRetry={() => router.refresh()}
                />
              ) : undefined
            }
            empty={
              <EmptyState
                title={hasFilters ? "No matching transactions" : "No transactions yet"}
                description={
                  hasFilters
                    ? "No row matches these filters."
                    : "Import a bank statement to start your books."
                }
                action={
                  hasFilters ? (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSearchText("");
                        push({
                          q: undefined,
                          search: undefined,
                          type: undefined,
                          accountId: undefined,
                          categoryId: undefined,
                          importId: undefined,
                          dateFrom: undefined,
                          dateTo: undefined,
                          uncategorized: undefined,
                          lowConfidence: undefined,
                          status: undefined,
                        });
                      }}
                    >
                      Clear filters
                    </Button>
                  ) : (
                    <Link
                      href="/import"
                      className={buttonVariants({ variant: "outline" })}
                    >
                      <FileUp className="h-4 w-4" aria-hidden="true" />
                      Import a statement
                    </Link>
                  )
                }
              />
            }
          />
        </Card>
      </div>

      {formOpen && (
        <TransactionForm
          key={editing?.id ?? "new"}
          open={formOpen}
          onClose={() => setFormOpen(false)}
          transaction={editing}
          defaultType={lockedType}
          accounts={accounts}
          categories={categories}
          onSaved={handleSaved}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        pending={deleting}
        title="Delete transaction?"
        description={
          deleteTarget ? (
            <>
              &ldquo;{deleteTarget.description}&rdquo; on{" "}
              {formatIsoDate(deleteTarget.date)} will be permanently removed.
            </>
          ) : undefined
        }
      />
    </AppShell>
  );
}
