import { z } from "zod";

export const TRANSACTION_TYPES = ["income", "expense", "transfer"] as const;
export const TRANSACTION_TYPE_LABELS: Record<(typeof TRANSACTION_TYPES)[number], string> = {
  income: "Income",
  expense: "Expense",
  transfer: "Transfer",
};

const optionalNickname = z
  .string()
  .trim()
  .max(120)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9 _.-]*$/, "Use letters, numbers, spaces, dots, dashes.")
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v));

// Server-side authoritative schema for creating/updating transactions.
// Amount stays a STRING ("250.50") so no floating-point conversion happens at
// the boundary; it is stored as Postgres `numeric` and formatted by the
// deterministic finance engine.
export const transactionInputSchema = z
  .object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date (YYYY-MM-DD).")
      .refine((v) => {
        const d = new Date(`${v}T00:00:00.000Z`);
        return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
      }, "That date is not valid."),
    description: z
      .string()
      .trim()
      .min(1, "Description is required.")
      .max(200, "Description must be 200 characters or fewer."),
    amount: z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/, "Enter an amount, e.g. 2500 or 2500.00."),
    type: z.enum(TRANSACTION_TYPES),
    accountId: z.uuid().nullable().optional(),
    categoryId: z.uuid().nullable().optional(),
    reference: z
      .string()
      .trim()
      .max(100, "Reference must be 100 characters or fewer.")
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    notes: z
      .string()
      .trim()
      .max(500, "Notes must be 500 characters or fewer.")
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
  })
  .superRefine((data, ctx) => {
    // "0", "0.0", "00", "000.00", etc. all pass the format regex but are
    // economically zero; reject every numeric zero variant.
    if (Number(data.amount) === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Amount must be greater than zero.",
      });
    }
  });

export const transactionIdSchema = z.uuid("Invalid transaction id.");

/**
 * Client-side mirror of the amount rule, for inline feedback before the server
 * validates authoritatively. Returns the message to show, or undefined when the
 * value is an acceptable positive decimal. Kept separate from the Zod schema
 * because the form reads it on blur from the live input.
 */
export function amountFieldError(raw: string): string | undefined {
  const value = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) <= 0) {
    return "Enter a positive amount";
  }
  return undefined;
}

/** Sort keys the transactions list accepts. */
export const TRANSACTION_SORT_KEYS = ["date", "amount", "description", "createdAt"] as const;

export const transactionListQuerySchema = z.object({
  page: z.coerce
    .number()
    .int()
    .default(1)
    .transform((v) => Math.max(1, v)),
  pageSize: z.coerce
    .number()
    .int()
    .default(20)
    .transform((v) => Math.min(100, Math.max(1, v))),
  q: z.string().trim().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
  accountId: z.uuid().optional(),
  categoryId: z.uuid().optional(),
  importId: z.uuid().optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** "1" restricts to non-transfer transactions with no category. */
  uncategorized: z.literal("1").optional(),
  /** "1" restricts to low-confidence AI categorizations needing review. */
  lowConfidence: z.literal("1").optional(),
  /**
   * Free-form status alias kept in the URL for shareable links; only
   * "review" is meaningful and it is canonicalized to lowConfidence=1 by
   * the transactions page. Kept as a plain string so a junk value can never
   * invalidate (and reset) the rest of the query.
   */
  status: z.string().max(20).optional(),
  sortBy: z.enum(TRANSACTION_SORT_KEYS).default("date"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

export type TransactionInput = z.infer<typeof transactionInputSchema>;
export type TransactionListQuery = z.infer<typeof transactionListQuerySchema>;

export { optionalNickname };