const DAY_MS = 24 * 60 * 60 * 1000;

function dateFromDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

function dayFromDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** Return the immediately preceding calendar period, or an equal-length window. */
export function shiftRangeBack(from: string, to: string): [string, string] {
  const start = dateFromDay(from);
  const end = dateFromDay(to);
  const startYear = start.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  const startMonth = start.getUTCMonth();
  const endMonth = end.getUTCMonth();
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();

  if (
    startMonth === 0 &&
    startDay === 1 &&
    endMonth === 11 &&
    endDay === 31 &&
    startYear === endYear
  ) {
    return [`${startYear - 1}-01-01`, `${startYear - 1}-12-31`];
  }

  if (
    startYear === endYear &&
    startMonth === endMonth &&
    startDay === 1 &&
    endDay === lastDayOfMonth(startYear, startMonth)
  ) {
    const priorStart = new Date(Date.UTC(startYear, startMonth - 1, 1));
    const priorEnd = new Date(Date.UTC(startYear, startMonth, 0));
    return [dayFromDate(priorStart), dayFromDate(priorEnd)];
  }

  const isCalendarQuarter =
    startDay === 1 &&
    startMonth % 3 === 0 &&
    endYear === startYear &&
    endMonth === startMonth + 2 &&
    endDay === lastDayOfMonth(endYear, endMonth);
  if (isCalendarQuarter) {
    const priorStart = new Date(Date.UTC(startYear, startMonth - 3, 1));
    const priorEnd = new Date(Date.UTC(startYear, startMonth, 0));
    return [dayFromDate(priorStart), dayFromDate(priorEnd)];
  }

  const windowDays = Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
  const priorEnd = new Date(start.getTime() - DAY_MS);
  const priorStart = new Date(start.getTime() - windowDays * DAY_MS);
  return [dayFromDate(priorStart), dayFromDate(priorEnd)];
}
