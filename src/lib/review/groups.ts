// ============================================================
// LedgerAI — low-confidence review grouping (pure, tenant-agnostic)
// ------------------------------------------------------------
// Groups pending review rows by a READABLE bank-statement label plus the
// AI's suggested category. Raw narration is kept only as samples so a phone
// number or a date fragment never becomes the card title. The service layer
// supplies only rows already scoped to the session's business.
// ============================================================

import { majorAmount } from "@/lib/finance/engine";
import { normalizeText } from "@/lib/import/normalize";

export interface ReviewRowInput {
  id: string;
  description: string;
  amount: string;
  date: string;
  categoryId: string | null;
  aiCategory: string | null;
  aiConfidence: number | null;
  type: "income" | "expense" | "transfer";
}

export interface ReviewGroup {
  /** Stable key derived from cleaned label + suggested category. */
  key: string;
  /** Readable label shown as the card title (never raw narration). */
  label: string;
  /** "Income", "Expense", "Transfer" or a slash-joined mix. */
  typeLabel: string;
  rowCount: number;
  /** Absolute total in major currency units. */
  totalAmount: number;
  dateFrom: string;
  dateTo: string;
  suggestedCategory: string;
  /** First three raw descriptions, oldest first. */
  samples: string[];
  /** Every row in the group, including single-row override targets. */
  rows: ReviewRowInput[];
  /** Set for transfer groups keyed by the normalised counterparty name. */
  transfer?: {
    direction: "from" | "to";
    /** Canonical lower-case, token-sorted counterparty name. */
    counterparty: string;
  };
  /** True when the sender matches a configured business account holder. */
  ownTransfer?: boolean;
}

const CURRENCY = /₦|\bNGN\b/gi;
/** Phone numbers and references are 6+ contiguous digits in OPay narration. */
const LONG_DIGITS = /\b\d{6,}\b/g;
const SIZE = /\b\d+(?:\.\d+)?\s?(?:gb|mb)\b/gi;
const BRACKETED_DURATION =
  /\([^)]*\b(?:days?|weeks?|months?|mins?|minutes?|hours?|gb|mb)\b[^)]*\)/gi;
const REPEATED_WORD = /\b(\w+)(?:\s+\1)+\b/gi;
const DATE_FRAGMENT =
  /\b(?:0?[1-9]|[12]\d|3[01])[A-Z]{3}(?:\d{4})?\b|\b[A-Z]{3}(?:0?[1-9]|[12]\d|3[01])\b/g;

/** Statement plumbing that never makes a readable counterparty. */
const PLUMBING_WORDS: ReadonlySet<string> = new Set([
  "POS", "ATM", "USSD", "WEB", "NIP", "TRF", "TFR", "REF", "PURCHASE",
  "PAYMENT", "VIA", "DEBIT", "CREDIT", "ONLINE", "MOBILE",
]);

/** Single words that are too generic to use as a card title on their own. */
const GENERIC_SINGLE_WORDS: ReadonlySet<string> = new Set([
  "PLAN", "WEEKLY", "MONTHLY", "DAILY", "MINS", "MIN", "MINUTES", "BUNDLE",
  "CAMPUS", "PURCHASE", "PAYMENT", "WITHDRAWAL", "CASH", "AIRTIME",
]);

const ACRONYMS: ReadonlySet<string> = new Set([
  "MTN", "GLO", "POS", "ATM", "NIP", "USSD", "OPAY", "NGN", "GTB", "UBA", "BTC",
]);

/** Narrations that describe a bank-to-bank movement rather than a purchase. */
const TRANSFER_TRIGGER =
  /\b(?:INWARD\s+TRANSFER|OUTWARD\s+TRANSFER|LOCAL\s+FUNDS?\s+TRANSFER|TRANSFER|TRANSF|TRF|TFR|NIP|PAYCOM|OPAY\s+DIGITAL)\b/;

/** Banks, gateways, honourifics and truncated fragments after a counterparty name. */
const TRANSFER_NOISE: ReadonlySet<string> = new Set([
  "TRANSFER", "TRANSF", "TRF", "TFR", "INWARD", "OUTWARD", "LOCAL", "FUNDS", "FUND",
  "FROM", "TO", "NIP", "PAYCOM", "OPAY", "DIGITAL", "SERVI", "SERVICE", "SERVICES",
  "MR", "MRS", "MS", "MISS", "DR", "BANK", "BANKS", "PLC", "UNITED", "GTBANK", "GT",
  "ACCESS", "ZENITH", "FIRST", "ECOBANK", "WEMA", "STERLING", "FIDELITY", "UNION",
  "POLARIS", "PROVIDUS", "NIBSS", "KUDA", "MONIEPOINT", "MONIE", "PALMPAY", "PAGA",
  "CREDIT", "DEBIT", "PAY", "TRANSACTION", "TXN", "REF", "LIMITED", "LTD",
]);

export interface TransferIdentity {
  direction: "from" | "to";
  /** Lower-case, token-sorted name used for grouping. */
  nameKey: string;
  /** Lower-case name in statement order, retained for display candidates. */
  displayName: string;
}

/** True when two tokens differ by at most one insert/delete/replace edit. */
export function tokenWithinOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (a.length < b.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  if (i < a.length || j < b.length) edits += 1;
  return edits <= 1;
}

export function namesFuzzyMatch(a: string, b: string): boolean {
  const left = a.split(" ");
  const right = b.split(" ");
  return (
    left.length === right.length &&
    left.every((token, index) => tokenWithinOne(token, right[index]))
  );
}

/**
 * Deterministic fuzzy canonicalisation. Input order never affects the result:
 * names are sorted first and each cluster is represented by its smallest key.
 */
function canonicaliseNames(values: string[]): Map<string, string> {
  const unique = [...new Set(values)].sort();
  const clusters: string[][] = [];
  for (const value of unique) {
    const cluster = clusters.find((candidate) => namesFuzzyMatch(candidate[0], value));
    if (cluster) cluster.push(value);
    else clusters.push([value]);
  }
  const canonical = new Map<string, string>();
  for (const cluster of clusters) {
    for (const value of cluster) canonical.set(value, cluster[0]);
  }
  return canonical;
}

/** Strip transfer plumbing and bank noise, returning only the counterparty. */
export function transferIdentity(raw: string): TransferIdentity | null {
  const upper = normalizeText(raw).toUpperCase();
  if (!TRANSFER_TRIGGER.test(upper)) return null;

  const tokensFor = (text: string): string[] => {
    const seen = new Set<string>();
    return cleanReviewDescription(text)
      .split(" ")
      .filter(
        (token) =>
          token.length > 1 &&
          !TRANSFER_NOISE.has(token) &&
          !/^\d{3,4}$/.test(token),
      )
      .map((token) => token.toLowerCase())
      .filter((token) => {
        if (seen.has(token)) return false;
        seen.add(token);
        return true;
      });
  };

  // OPay/GTBank narrations often print the sender before a "/", then repeat
  // plumbing (and sometimes the same name) after it. That first segment is the
  // reliable counterparty; later "transfer to" text is the destination bank.
  const firstSegment = upper.split("/")[0] ?? upper;
  const firstTokens = tokensFor(firstSegment);
  const firstHasTo = /\bTO\b/.test(firstSegment);
  const firstHasFrom = /\bFROM\b/.test(firstSegment);
  const firstIncoming = /\b(INWARD|LOCAL|FUNDS|CREDIT|DEPOSIT)\b/.test(firstSegment);
  const firstDirection: TransferIdentity["direction"] =
    firstHasTo && !firstHasFrom && !firstIncoming ? "to" : "from";

  const nameTokens = firstTokens.length > 0 ? firstTokens : tokensFor(raw);
  if (nameTokens.length === 0) return null;

  const wholeHasTo =
    /\bTO\b/.test(upper) &&
    !/\bFROM\b/.test(upper) &&
    !/\b(INWARD|LOCAL|FUNDS|CREDIT|DEPOSIT)\b/.test(upper);
  const direction: TransferIdentity["direction"] =
    firstTokens.length > 0 ? firstDirection : wholeHasTo ? "to" : "from";

  return {
    direction,
    nameKey: [...nameTokens].sort().join(" "),
    displayName: nameTokens.join(" "),
  };
}

function transferLabel(direction: TransferIdentity["direction"], nameKey: string): string {
  return `Transfer ${direction} ${titleCase(nameKey)}`;
}

/** Collapse statement noise without losing the counterparty phrase. */
export function cleanReviewDescription(raw: string): string {
  const cleaned = normalizeText(raw)
    .replace(CURRENCY, " ")
    .replace(LONG_DIGITS, " ")
    .replace(BRACKETED_DURATION, " ")
    .replace(SIZE, " ")
    .toUpperCase()
    .replace(REPEATED_WORD, "$1")
    .replace(DATE_FRAGMENT, " ");

  return normalizeText(
    cleaned
      .split(/[^A-Z0-9]+/)
      .filter((token) => token !== "" && !PLUMBING_WORDS.has(token))
      .join(" "),
  );
}

function titleCase(value: string): string {
  const titled = value
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .replace(/\b(mtn|glo|pos|atm|nip|ussd|opay|ngn|gtb|uba|btc)\b/gi, (word) =>
      ACRONYMS.has(word.toUpperCase()) ? word.toUpperCase() : word,
    );
  return normalizeText(titled);
}

/**
 * Map the common Nigerian bank-statement shapes to a human label. The raw
 * description is still stored on each sample row; only the card title is
 * normalised here. Transfer labels keep the counterparty name.
 */
export function reviewGroupLabel(raw: string): string {
  const cleaned = cleanReviewDescription(raw);
  if (!cleaned) return "Unlabelled transaction";

  const transfer = transferIdentity(raw);
  if (transfer) return transferLabel(transfer.direction, transfer.displayName);

  if (/\bAIRTIME\b|\bRECHARGE\b|\bTOP\s*UP\b/.test(cleaned)) return "Airtime";

  if (
    /\bDATA\b|\bPLAN\b|\bBUNDLE\b|\bMINS?\b|\bMINUTES\b/.test(cleaned)
  ) {
    return "Mobile data";
  }

  if (/\bPOS\b|\bATM\b|\bWITHDRAWAL\b/.test(cleaned)) return "Cash withdrawal";

  const words = cleaned.split(" ");
  if (words.length === 1 && GENERIC_SINGLE_WORDS.has(words[0])) {
    return "Unlabelled transaction";
  }

  return titleCase(cleaned).slice(0, 64);
}

/** Stable, case-insensitive grouping key for a description's readable label. */
export function reviewMerchantKey(description: string): string {
  const transfer = transferIdentity(description);
  if (transfer) {
    return `TRANSFER ${transfer.direction.toUpperCase()} ${transfer.nameKey}`.toUpperCase();
  }
  return reviewGroupLabel(description).toUpperCase();
}

function groupKey(label: string, aiCategory: string | null): string {
  return `${label}\u0000${normalizeText(aiCategory ?? "No suggestion").toUpperCase()}`;
}

function typeLabelFor(rows: ReviewRowInput[]): string {
  const types = [...new Set(rows.map((row) => row.type))];
  return types
    .map((type) => (type === "income" ? "Income" : type === "expense" ? "Expense" : "Transfer"))
    .join(" / ");
}

/**
 * Group low-confidence rows by readable label + suggested category. Groups
 * are ordered by absolute amount so the money that matters most is reviewed
 * first; the key tie-break keeps the order deterministic.
 */
export function groupLowConfidenceRows(rows: ReviewRowInput[]): ReviewGroup[] {
  const identities = new Map<string, TransferIdentity>();
  for (const row of rows) {
    const identity = transferIdentity(row.description);
    if (identity) identities.set(row.id, identity);
  }
  const byDirection = {
    from: canonicaliseNames(
      [...identities.values()].filter((item) => item.direction === "from").map((item) => item.nameKey),
    ),
    to: canonicaliseNames(
      [...identities.values()].filter((item) => item.direction === "to").map((item) => item.nameKey),
    ),
  };

  const canonicalFor = (rowId: string): TransferIdentity | null => {
    const identity = identities.get(rowId);
    if (!identity) return null;
    const nameKey = byDirection[identity.direction].get(identity.nameKey) ?? identity.nameKey;
    return { ...identity, nameKey };
  };

  // Keep statement word order for the label, but spell every token using the
  // canonical cluster so "Timlehin" does not become the group's public name.
  const displayFor = new Map<string, string>();
  for (const [rowId, identity] of identities) {
    const canonical = canonicalFor(rowId)!;
    const mapKey = `${canonical.direction}\u0000${canonical.nameKey}`;
    const spelling = canonical.nameKey.split(" ");
    const display = identity.displayName
      .split(" ")
      .map((token) => spelling.find((candidate) => tokenWithinOne(token, candidate)) ?? token)
      .join(" ");
    const existing = displayFor.get(mapKey);
    if (!existing || display.localeCompare(existing) < 0) displayFor.set(mapKey, display);
  }

  const buckets = new Map<string, ReviewRowInput[]>();
  for (const row of rows) {
    const transfer = canonicalFor(row.id);
    const merchant = transfer
      ? `TRANSFER ${transfer.direction.toUpperCase()} ${transfer.nameKey}`
      : reviewMerchantKey(row.description);
    const key = groupKey(merchant, row.aiCategory);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(row);
    else buckets.set(key, [row]);
  }

  return [...buckets.entries()]
    .map(([key, groupRows]): ReviewGroup => {
      const ordered = [...groupRows].sort((a, b) => a.date.localeCompare(b.date));
      const suggested = normalizeText(ordered[0].aiCategory ?? "No suggestion");
      const transfer = canonicalFor(ordered[0].id);
      const display = transfer
        ? displayFor.get(`${transfer.direction}\u0000${transfer.nameKey}`) ?? transfer.nameKey
        : null;
      return {
        key,
        label: transfer && display
          ? transferLabel(transfer.direction, display)
          : reviewGroupLabel(ordered[0].description),
        typeLabel: typeLabelFor(ordered),
        rowCount: ordered.length,
        totalAmount: ordered.reduce(
          (sum, row) => sum + Math.abs(majorAmount(row.amount)),
          0,
        ),
        dateFrom: ordered[0].date,
        dateTo: ordered[ordered.length - 1].date,
        suggestedCategory: suggested || "No suggestion",
        samples: ordered.slice(0, 3).map((row) => row.description),
        rows: ordered,
        ...(transfer
          ? { transfer: { direction: transfer.direction, counterparty: transfer.nameKey } }
          : {}),
      };
    })
    .sort(
      (a, b) => b.totalAmount - a.totalAmount || a.label.localeCompare(b.label),
    );
}
