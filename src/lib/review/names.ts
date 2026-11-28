// ============================================================
// Counterparty ↔ account-holder name matching (pure, tenant-agnostic)
// ------------------------------------------------------------
// Used only to decide whether a transfer group is the owner's own money
// moving between accounts. Names are lower-cased, token-sorted and compared
// with the same one-edit tolerance used by transfer grouping.
// ============================================================

import { normalizeText } from "@/lib/import/normalize";
import { namesFuzzyMatch } from "@/lib/review/groups";

const NAME_NOISE: ReadonlySet<string> = new Set([
  "MR", "MRS", "MS", "MISS", "DR", "BANK", "BANKS", "PLC",
  "UNITED", "GTBANK", "GT", "ACCESS", "ZENITH", "FIRST", "ECOBANK",
  "WEMA", "STERLING", "FIDELITY", "UNION", "POLARIS", "PROVIDUS",
]);

/** Canonical, order-insensitive key for a person's name. */
export function personNameKey(name: string): string {
  return normalizeText(name)
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(
      (token) =>
        token.length > 1 && !NAME_NOISE.has(token) && !/^\d{3,4}$/.test(token),
    )
    .map((token) => token.toLowerCase())
    .sort()
    .join(" ");
}

export function personNamesMatch(left: string, right: string): boolean {
  const a = personNameKey(left);
  const b = personNameKey(right);
  return a.length > 0 && b.length > 0 && namesFuzzyMatch(a, b);
}

/** A group is "own transfer" only when its sender is a configured holder. */
export function matchesAccountHolder(
  counterparty: string,
  holderNames: string[],
): boolean {
  return holderNames.some((holder) => personNamesMatch(counterparty, holder));
}
