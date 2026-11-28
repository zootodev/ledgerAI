/** Honest, bounded estimate: roughly five seconds per review group. */
export function reviewTimeEstimate(groupCount: number): string {
  const minutes = Math.max(1, Math.round((Math.max(0, groupCount) * 5) / 60));
  return `about ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}
