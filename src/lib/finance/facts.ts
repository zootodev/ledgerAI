// ============================================================
// LedgerAI — financial fact manifest (Stage 2)
// ------------------------------------------------------------
// Builds an immutable, verified fact set from an executed plan. Facts are
// the ONLY financial values that may reach a narration LLM, and they are
// rendered by trusted money logic — the LLM can re-write the wording, never
// the numbers. Facts carry stable ids (F1 = period, then canonical order)
// so the narration planner can reference them and the V2 frame can anchor
// them.
// ============================================================

import {
  financialFactSchema,
  type FinancialFact,
  type NarrationManifest,
} from "@/lib/ask/contracts";
import {
  comparisonPeriodLabel,
  priorPeriodLabel,
  resolvePeriod,
  type AssistantMetrics,
  type AssistantQuery,
} from "@/lib/finance/assistant";
import { percentChange, round } from "@/lib/finance/engine";
import {
  complementDistribution,
  DISTRIBUTION_DISPLAY_LIMIT,
  distribution,
} from "@/lib/finance/analysis";

/** Trusted money rendering — keeping this slow-path narration sample
 * consistent with the deterministic narration is a GOAL, so the same
 * Intl formatter used by answerFromMetrics is replicated exactly here. */
export function formatFactMoney(value: number, currency: string): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(round(value, 0));
}

export function formatFactPercent(value: number): string {
  return `${round(value, 0).toLocaleString("en-NG")}%`;
}

/** Signed percentage with sign + locale digits, matching
 *  answerFromMetrics' formatSignedPercent so the manifest and the
 *  deterministic renderer cite the identical value ("-8%", "+43%"). */
export function formatFactSignedPercent(value: number): string {
  const rounded = round(Math.abs(value), 0);
  return `${value > 0 ? "+" : "-"}${rounded.toLocaleString("en-NG")}%`;
}

export interface FactManifestInput {
  query: AssistantQuery;
  metrics: AssistantMetrics;
  currency: string;
  now: Date;
}

export interface BuiltFactManifest {
  manifest: NarrationManifest;
  /** Id of the fact carrying the anchorable expense total (null when none). */
  moneyFactId: string | null;
}

function answerKindFor(query: AssistantQuery): NarrationManifest["answerKind"] {
  switch (query.intent) {
    case "expenseBreakdown":
    case "spendingDistribution":
      return "breakdown";
    case "periodComparison":
      return "comparison";
    case "expenseImpact":
      return query.mode === "hypothetical" || query.mode === "comparison"
        ? "hypothetical"
        : "summary";
    default:
      return "summary";
  }
}

function allowedTemplatesFor(kind: NarrationManifest["answerKind"]): NarrationManifest["allowedTemplates"] {
  switch (kind) {
    case "comparison":
      return ["direct", "explain"];
    case "breakdown":
      return ["direct", "brief", "ranked"];
    case "hypothetical":
      return ["direct", "explain"];
    default:
      return ["direct", "brief", "explain"];
  }
}

/**
 * Immutable verified fact manifest. Every fact is validated against
 * financialFactSchema as it is built; building never throws on data (only on
 * genuinely malformed count structures, which the engine cannot produce).
 */
export function buildFactManifest(input: FactManifestInput): BuiltFactManifest | null {
  const { query, metrics, currency, now } = input;
  const period = resolvePeriod(query.period, now);
  const kind = answerKindFor(query);
  if (kind === "clarification" || kind === "insufficient") return null;

  const money = (v: number) => formatFactMoney(v, currency);
  const facts: FinancialFact[] = [];
  let n = 1;
  const add = (factKind: FinancialFact["kind"], display: string, required: boolean) => {
    facts.push(financialFactSchema.parse({ id: `F${n++}`, kind: factKind, display, required }));
  };

  add("period", period.label, true);
  let moneyFactId: string | null = null;

  switch (query.intent) {
    case "balance":
      add("money", money(metrics.balance ?? 0), true);
      break;

    case "income":
      add("money", money(metrics.summary.revenue), true);
      if (metrics.priorSummary) {
        const priorLabel = priorPeriodLabel(query.period, now);
        add("relation", `prior ${priorLabel}: ${money(metrics.priorSummary.revenue)}`, true);
        addDeltaRelation(add, priorLabel, metrics.summary.revenue, metrics.priorSummary.revenue);
      }
      break;

    case "expenses":
      add("money", money(metrics.summary.expenses), true);
      if (metrics.summary.expenses === 0) {
        add("relation", "no spending recorded", true);
      }
      if (metrics.priorSummary) {
        const priorLabel = priorPeriodLabel(query.period, now);
        add("relation", `prior ${priorLabel}: ${money(metrics.priorSummary.expenses)}`, true);
        addDeltaRelation(add, priorLabel, metrics.summary.expenses, metrics.priorSummary.expenses);
      }
      break;

    case "profit":
      add("money", money(metrics.summary.netProfit), true);
      add("money", `revenue ${money(metrics.summary.revenue)}`, true);
      add("money", `expenses ${money(metrics.summary.expenses)}`, true);
      if (metrics.summary.profitMargin !== null) {
        add("percent", formatFactPercent(metrics.summary.profitMargin), true);
      }
      break;

    case "profitMargin":
      if (metrics.summary.profitMargin !== null) {
        add("percent", formatFactPercent(metrics.summary.profitMargin), true);
      }
      add("money", money(metrics.summary.netProfit), true);
      add("money", `revenue ${money(metrics.summary.revenue)}`, true);
      add("money", `expenses ${money(metrics.summary.expenses)}`, true);
      break;

    case "topCategory": {
      const top = metrics.categoryTotals[0];
      if (!top || top.amount <= 0) {
        add("relation", "no spending recorded", true);
        add("money", money(0), true);
        break;
      }
      add("category", top.categoryName, true);
      add("money", money(top.amount), true);
      const share =
        metrics.summary.expenses > 0 ? round((top.amount / metrics.summary.expenses) * 100, 1) : 0;
      add("percent", formatFactPercent(share), true);
      break;
    }

    case "lowestCategory": {
      const active = metrics.categoryTotals.filter((c) => c.amount > 0);
      if (active.length === 0) {
        add("relation", "no spending recorded", true);
        add("money", money(0), true);
        break;
      }
      const least = Math.min(...active.map((c) => c.amount));
      const tied = active.filter((c) => c.amount === least).map((c) => c.categoryName).sort();
      add("category", tied.join(", "), true);
      add("money", money(least), true);
      break;
    }

    case "categorySpend":
      add("category", query.category ?? "all", true);
      {
        if (metrics.summary.expenses === 0) {
          add("relation", "no spending recorded", true);
        }
        const total =
          metrics.categoryTotals.find(
            (c) => c.categoryName.toLowerCase() === query.category?.toLowerCase(),
          ) ?? null;
        add("money", money(total?.amount ?? 0), true);
        if (metrics.priorSummary && total && total.priorAmount >= 0) {
          const priorLabel = priorPeriodLabel(query.period, now);
          add("money", `prior ${priorLabel}: ${money(total.priorAmount)}`, true);
          addDeltaRelation(add, priorLabel, total.amount, total.priorAmount);
        }
      }
      break;

    // Phase 17 — category share. Certifies the trusted share of the period's
    // expenses derived the same way the deterministic renderer derives it
    // (distribution against the same period total). Share is REQUIRED and is
    // NEVER the prior-period change — the delta, when present, is a separate
    // non-required relation so the narrator may not swap one for the other.
    case "categoryShare":
      if (metrics.summary.expenses === 0) {
        add("relation", "no spending recorded", true);
        add("money", money(0), true);
        add("percent", formatFactPercent(0), true);
        break;
      }
      add("category", query.category ?? "all", true);
      {
        const active = metrics.categoryTotals.filter((c) => c.amount > 0);
        const total =
          metrics.summary.expenses > 0
            ? round(metrics.summary.expenses, 2)
            : round(active.reduce((sum, c) => sum + c.amount, 0), 2);
        const found =
          distribution(active, total).find(
            (c) => c.categoryName.toLowerCase() === query.category?.toLowerCase(),
          ) ?? null;
        const amount = found?.amount ?? 0;
        const share = found?.share ?? 0;
        add("money", money(amount), true);
        add("percent", formatFactPercent(share), true);
        if (metrics.priorSummary) {
          const priorLabel = priorPeriodLabel(query.period, now);
          const totalRow = metrics.categoryTotals.find(
            (c) => c.categoryName.toLowerCase() === query.category?.toLowerCase(),
          );
          if (totalRow && totalRow.priorAmount >= 0) {
            add("money", `prior ${priorLabel}: ${money(totalRow.priorAmount)}`, true);
            addDeltaRelation(add, priorLabel, totalRow.amount, totalRow.priorAmount);
          }
        }
      }
      break;

    case "transactionCount": {
      if (!metrics.count) return null;
      const c = metrics.count;
      add("count", `${c.income + c.expenses + c.transfers} transactions`, true);
      add("count", `${c.income} income`, true);
      add("count", `${c.expenses} expenses`, true);
      add("count", `${c.transfers} transfers`, false);
      break;
    }

    case "expenseImpact": {
      add("money", `revenue ${money(metrics.summary.revenue)}`, true);
      add("money", `expenses ${money(metrics.summary.expenses)}`, true);
      add("money", `net profit ${money(metrics.summary.netProfit)}`, true);
      if (query.category) add("category", query.category, false);
      if (query.hypotheticalAmount !== undefined) {
        const goal = query.effectGoal ?? "profit";
        const operation = query.operation ?? "decrease";
        let shifted = 0;
        if (goal === "expenses") {
          shifted = operation === "decrease"
            ? metrics.summary.expenses - query.hypotheticalAmount
            : metrics.summary.expenses + query.hypotheticalAmount;
        } else {
          shifted = metrics.summary.netProfit + (operation === "increase" ? query.hypotheticalAmount : -query.hypotheticalAmount);
        }
        add("money", `${operation} ${money(query.hypotheticalAmount)}`, true);
        add("money", `after ${money(Math.max(shifted, 0))}`, true);
      }
      if (metrics.priorSummary) {
        const priorLabel = priorPeriodLabel(query.period, now);
        add("relation", `prior net profit ${money(metrics.priorSummary.netProfit)}`, false);
        addDeltaRelation(add, priorLabel, metrics.summary.revenue, metrics.priorSummary.revenue);
      }
      break;
    }

    case "expenseBreakdown": {
      const active = metrics.categoryTotals.filter((c) => c.amount > 0);
      if (active.length === 0) {
        if (metrics.summary.expenses > 0) return null;
        add("relation", "no spending recorded", true);
        moneyFactId = `F${n}`;
        add("money", `${money(0)} total`, true);
        break;
      }
      const total =
        metrics.summary.expenses > 0
          ? metrics.summary.expenses
          : round(active.reduce((sum, c) => sum + c.amount, 0), 2);
      moneyFactId = `F${n}`;
      add("money", `${money(total)} total`, true);
      const remaining = Math.min(4, active.length);
      for (const c of active.slice(0, remaining)) {
        add("category", c.categoryName, true);
        add("money", money(c.amount), true);
        const share = total > 0 ? round((c.amount / total) * 100, 1) : 0;
        add("percent", formatFactPercent(share), false);
      }
      break;
    }

    case "spendingDistribution": {
      const active = metrics.categoryTotals.filter((c) => c.amount > 0);
      if (active.length === 0) {
        if (metrics.summary.expenses > 0) return null;
        add("relation", "no spending recorded", true);
        moneyFactId = `F${n}`;
        add("money", `${money(0)} total`, true);
        break;
      }
      const total =
        metrics.summary.expenses > 0
          ? round(metrics.summary.expenses, 2)
          : round(active.reduce((sum, c) => sum + c.amount, 0), 2);

      // Phase 15 — category complement (remainder) facts. Every figure the
      // deterministic complement answer cites is certified here so the narrator
      // may reword the complement without inventing a number. Member category
      // facts are capped (members beyond the cap are never named by the
      // deterministic text, and an unverified name stays rejectable). The full
      // period-wide total is NOT a required fact for complement answers —
      // neither the deterministic text nor the golden examples cite it — so it
      // must not force coverage (mirrors the Phase 12 delta lesson).
      if (query.complement) {
        const computed = complementDistribution(
          distribution(active, total),
          total,
          query.complement.kind === "excluding"
            ? [query.complement.category]
            : [],
        );
        if (computed.members.length === 0) {
          add("relation", "no remaining categories", true);
          if (query.complement.kind === "excluding") {
            add("category", query.complement.category, false);
          }
          break;
        }
        add("money", `${money(computed.totalAmount)} total`, true);
        add("percent", formatFactPercent(computed.totalShare), true);
        // Members are REQUIRED only when the deterministic complement text
        // actually names them (count ≤ the display limit). For a large bulk
        // remainder the text cites only the combined figure + share, so naming
        // the members must not be forced — mirroring the Phase 12 delta lesson.
        const membersNamed = computed.members.length <= DISTRIBUTION_DISPLAY_LIMIT;
        for (const c of computed.members.slice(0, 20)) {
          add("category", c.categoryName, membersNamed);
        }
        if (query.complement.kind === "excluding") {
          add("category", query.complement.category, false);
        }
        break;
      }

      add("money", `${money(total)} total`, true);
      const remaining = Math.min(DISTRIBUTION_DISPLAY_LIMIT, active.length);
      for (const c of active.slice(0, remaining)) {
        add("category", c.categoryName, true);
        const share = total > 0 ? round((c.amount / total) * 100, 1) : 0;
        add("percent", formatFactPercent(share), false);
      }
      break;
    }

    case "incomeVsExpenses":
      add("money", `revenue ${money(metrics.summary.revenue)}`, true);
      add("money", `expenses ${money(metrics.summary.expenses)}`, true);
      add("money", `net profit ${money(metrics.summary.netProfit)}`, true);
      if (metrics.summary.profitMargin !== null) {
        add("percent", formatFactPercent(metrics.summary.profitMargin), true);
      }
      break;

    case "periodComparison": {
      const prior = metrics.priorSummary;
      if (!prior) return null;
      const priorLabel = comparisonPeriodLabel(query, now);
      add("relation", `compared to ${priorLabel}`, true);
      const target = query.target ?? null;
      if (target === null) {
        add("money", `revenue ${money(metrics.summary.revenue)} → ${money(prior.revenue)}`, true);
        add("money", `expenses ${money(metrics.summary.expenses)} → ${money(prior.expenses)}`, true);
        add("money", `profit ${money(metrics.summary.netProfit)} → ${money(prior.netProfit)}`, true);
      } else {
        const current = pick(target, metrics.summary);
        const before = pick(target, prior);
        if (current !== null && before !== null) {
          add("category", targetLabel(target), false);
          add("money", `current ${money(current)}`, true);
          add("money", `prior ${money(before)}`, true);
          const pct = before !== 0 ? round(((current - before) / Math.abs(before)) * 100, 1) : null;
          if (pct !== null) add("percent", formatFactPercent(Math.abs(pct)), false);
        }
      }
      break;
    }
  }

  const manifest = { answerKind: kind, facts, allowedTemplates: allowedTemplatesFor(kind) };
  return { manifest, moneyFactId };
}

/**
 * Certify the exact prior-period percentage delta the deterministic renderer
 * may display (answerFromMetrics deltaTail / categoryDeltaTail / the expense
 * impact revenue sentence). Uses ONLY the trusted percentChange — never a
 * calculation the engine itself would not render — and it is skipped whenever
 * the renderer would skip it (no prior baseline). Marking it non-required keeps
 * the delta available to the narrator without forcing every narration to cite
 * it; the deterministic fallback stays inside the grounding contract.
 */
function addDeltaRelation(
  add: (kind: FinancialFact["kind"], display: string, required: boolean) => void,
  priorLabel: string | null,
  current: number,
  prior: number,
): void {
  if (priorLabel === null) return;
  const delta = percentChange(current, prior);
  if (delta === null) return;
  add("relation", `vs prior ${priorLabel}: ${formatFactSignedPercent(delta)}`, false);
}

function pick(
  target: ComparisonTarget,
  summary: AssistantMetrics["summary"],
): number | null {
  switch (target) {
    case "income":
      return summary.revenue;
    case "expenses":
      return summary.expenses;
    case "profit":
      return summary.netProfit;
    case "balance":
      return summary.netProfit;
  }
}

function targetLabel(target: ComparisonTarget): string {
  switch (target) {
    case "income":
      return "income";
    case "expenses":
      return "spending";
    case "profit":
      return "profit";
    case "balance":
      return "cash balance";
  }
}

type ComparisonTarget = "income" | "expenses" | "profit" | "balance";