// ============================================================
// Business account-holder names (pure helpers)
// ------------------------------------------------------------
// Normalises the Settings text field and the name printed on an imported
// statement. No schema-specific code lives here so both paths agree.
// ============================================================

export const MAX_ACCOUNT_HOLDER_NAMES = 20;
const MAX_NAME_LENGTH = 120;

function clean(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 && trimmed.length <= MAX_NAME_LENGTH ? trimmed : null;
}

/** Parse a comma/newline-separated Settings field into a deduped list. */
export function parseAccountHolderNames(raw: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const part of raw.split(/[\n,]+/)) {
    const name = clean(part);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
    if (names.length === MAX_ACCOUNT_HOLDER_NAMES) break;
  }
  return names;
}

/** First-statement default: fill ONLY an empty setting, never overwrite edits. */
export function withStatementDefault(
  existing: string[],
  captured: Array<string | null | undefined>,
): string[] {
  if (existing.length > 0) return existing;
  return parseAccountHolderNames(captured.filter(Boolean).join("\n"));
}
