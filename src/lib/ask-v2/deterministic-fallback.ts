import { understand } from "@/lib/ask/understanding";
import type { SemanticPeriod, SemanticQuestion } from "@/lib/ask/semantics";
import { askV2ProposalSchema, type AskV2Proposal } from "./contracts";

function toAskV2Period(period: SemanticPeriod) {
  switch (period.kind) {
    case "this_month":
      return { kind: "thisMonth" as const };
    case "last_month":
      return { kind: "lastMonth" as const };
    case "this_year":
      return { kind: "thisYear" as const };
    case "last_year":
      return { kind: "lastYear" as const };
    case "all_time":
      return { kind: "allTime" as const };
    case "month":
      return { kind: "month" as const, month: period.month, year: period.year };
    case "recent":
      return { kind: "recent" as const, days: period.days };
    case "conversation_reference":
      return null;
  }
}

export function deterministicAskV2Proposal(
  message: string,
  now = new Date(),
): AskV2Proposal | null {
  const understood: SemanticQuestion = understand(message, now);
  if (understood.classification !== "query") return null;
  const period = toAskV2Period(understood.period);
  if (!period) return null;

  let candidate: unknown;
  switch (understood.intent) {
    case "balance":
      candidate = { tool: "balance" };
      break;
    case "expenses":
      candidate = { tool: "expense_summary", period };
      break;
    case "transaction_count":
      candidate = { tool: "transactions", period };
      break;
    case "spending_distribution":
    case "top_category":
      candidate = { tool: "category_ranking", period };
      break;
    case "category_spend":
      if (!understood.entity) return null;
      candidate = {
        tool: "expense_breakdown",
        period,
        category: understood.entity,
        categoryOrigin: "explicit",
      };
      break;
    case "period_comparison": {
      if (understood.target !== "expenses" || !understood.comparisonPeriod) return null;
      const priorPeriod = toAskV2Period(understood.comparisonPeriod);
      if (!priorPeriod) return null;
      candidate = {
        tool: "expense_comparison",
        currentPeriod: period,
        priorPeriod,
      };
      break;
    }
    default:
      return null;
  }

  const parsed = askV2ProposalSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}
