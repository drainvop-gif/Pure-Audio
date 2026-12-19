export const FREE_DAILY_LIMIT = 5;
export const FREE_MAX_DURATION_SECONDS = 5 * 60;

export function nextLagosMidnight(from = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const parts = Object.fromEntries(formatter.formatToParts(from).map((part) => [part.type, part.value]));
  const currentLagosDate = `${parts.year}-${parts.month}-${parts.day}`;
  const midnightUtc = new Date(`${currentLagosDate}T23:00:00.000Z`);
  return midnightUtc <= from ? new Date(midnightUtc.getTime() + 24 * 60 * 60 * 1000) : midnightUtc;
}
