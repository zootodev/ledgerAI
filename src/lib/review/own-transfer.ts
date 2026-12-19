import { transferIdentity } from "@/lib/review/groups";
import { matchesAccountHolder } from "@/lib/review/names";

export interface OwnTransferMatch {
  direction: "from" | "to";
  counterparty: string;
  matchedHolder: string;
}

export function displayOwnTransferDirection(
  description: string,
  direction: OwnTransferMatch["direction"],
): OwnTransferMatch["direction"] {
  return /\bOUTWARD\b/i.test(description) ? "to" : direction;
}

/**
 * Match a transaction narration against configured account-holder names using
 * the same transfer counterparty extraction and holder-name matcher as the
 * review flow. Returns null when the narration is not a transfer or no holder
 * matches.
 */
export function matchOwnTransfer(
  description: string,
  holderNames: string[],
): OwnTransferMatch | null {
  const identity = transferIdentity(description);
  if (!identity) return null;

  const matchedHolder = holderNames.find((holder) =>
    matchesAccountHolder(identity.nameKey, [holder]),
  );
  if (!matchedHolder) return null;

  return {
    direction: identity.direction,
    counterparty: identity.nameKey,
    matchedHolder,
  };
}
