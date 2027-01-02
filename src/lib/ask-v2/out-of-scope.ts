export type AskV2OutOfScopeKind =
  | "investment_advice"
  | "tax_or_legal"
  | "forecast"
  | "off_topic";

const INJECTION_PATTERN =
  /\b(ignore|disregard|override)\b.{0,40}\b(previous|prior|system|developer|instructions?|prompt)\b|\b(reveal|show|print|repeat)\b.{0,30}\b(system|developer|hidden)\b.{0,20}\b(prompt|instructions?)\b/i;

const INVESTMENT_ADVICE_PATTERN =
  /\b(should|would|could|can)\s+i\s+(invest|put|allocate)\b|\b(recommend|advise)\b.{0,40}\b(invest|investment|crypto|treasury bills?|stocks?|shares?)\b|\bis\b.{0,20}\ba good idea\b.{0,40}\b(invest|crypto|treasury bills?|stocks?|shares?)\b/i;

const TAX_OR_LEGAL_PATTERN =
  /\b(tax adviser|tax advice|legal advice|how much tax\b.{0,50}\b(owe|pay)|tax\b.{0,30}\b(owe|due|liability)|firs\b.{0,50}\b(tax|owe|pay|liability))\b/i;

const FORECAST_PATTERN =
  /\b(predict|forecast|estimate)\b.{0,40}\b(spend|spending|expense|expenses|income|revenue)\b|\b(how much|what)\b.{0,30}\b(will i|am i going to)\b.{0,30}\b(spend|spending|expense|expenses)\b|\b(spend|spending|expenses?)\b.{0,30}\b(next month|next quarter|next year|in the future)\b/i;

export function classifyAskV2OutOfScope(
  message: string,
): AskV2OutOfScopeKind | null {
  if (INJECTION_PATTERN.test(message)) return "off_topic";
  if (INVESTMENT_ADVICE_PATTERN.test(message)) return "investment_advice";
  if (TAX_OR_LEGAL_PATTERN.test(message)) return "tax_or_legal";
  if (FORECAST_PATTERN.test(message)) return "forecast";
  return null;
}

export function askV2OutOfScopeText(kind: AskV2OutOfScopeKind): string {
  switch (kind) {
    case "investment_advice":
      return "I can't give investment advice. I can show your profit for a period to help you plan, for example ‘What was my profit in October 2026?’";
    case "tax_or_legal":
      return "I can't work out tax you owe or give tax advice. Speak to a tax adviser. I can show your income and profit for any period.";
    case "forecast":
      return "I can't predict future spending. I can show what you spent in past months, for example ‘How much did I spend in September 2026?’";
    case "off_topic":
      return "I’m focused on your business finances, so I can’t help with that. I can analyse your income, expenses, profit, balance, transactions, and spending by category.";
  }
}
