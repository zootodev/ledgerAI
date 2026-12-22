export interface DatedDemoTransaction {
  date: string;
}

/**
 * Repeat the seed's month templates across the six completed months and the
 * current month-to-date, preserving each transaction's day-of-month pattern.
 */
export function expandDemoTransactions<T extends DatedDemoTransaction>(
  transactions: readonly T[],
  now: Date,
): T[] {
  if (transactions.length === 0) return [];

  const parsed = transactions.map((transaction) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(transaction.date);
    if (!match) throw new Error(`Invalid demo transaction date: ${transaction.date}`);
    return {
      transaction,
      month: Number(match[1]) * 12 + Number(match[2]) - 1,
      day: Number(match[3]),
    };
  });
  const firstTemplateMonth = Math.min(...parsed.map((item) => item.month));
  const lastTemplateMonth = Math.max(...parsed.map((item) => item.month));
  const templateMonthCount = lastTemplateMonth - firstTemplateMonth + 1;
  const currentMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const firstMonth = currentMonth - 6;

  return Array.from({ length: 7 }, (_, offset) => {
    const targetMonth = firstMonth + offset;
    const templateMonth = firstTemplateMonth + (offset % templateMonthCount);
    const year = Math.floor(targetMonth / 12);
    const month = targetMonth % 12;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    return parsed
      .filter((item) => item.month === templateMonth)
      .map(({ transaction, day }) => ({
        transaction,
        day: Math.min(day, daysInMonth),
      }))
      .filter((item) => offset !== 6 || item.day <= now.getUTCDate())
      .map(({ transaction, day }) => {
        const date = new Date(Date.UTC(year, month, day));
        const formattedDate = [
          date.getUTCFullYear().toString().padStart(4, "0"),
          (date.getUTCMonth() + 1).toString().padStart(2, "0"),
          date.getUTCDate().toString().padStart(2, "0"),
        ].join("-");
        return { ...transaction, date: formattedDate };
      });
  }).flat();
}
