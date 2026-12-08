import { format, formatDistanceToNow } from "date-fns";

const currencyUSDFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2
});
const compactNumberFormatter = new Intl.NumberFormat("en-US", { notation: "compact" });
const numberFormatter = new Intl.NumberFormat("en-US", { notation: "standard" });

const formatUSD = (value: number | string) => currencyUSDFormatter.format(Number(value));
const formatCents = (cents: number, currency: string): string => {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
};
const formatNumber = (value: number, options?: { compact?: boolean }): string => {
  if (options?.compact) {
    return compactNumberFormatter.format(value);
  }

  return numberFormatter.format(value);
};

// "5 minutes ago" or "in 3 minutes".
const formatRelativeTime = (date: Date | string) => {
  return formatDistanceToNow(new Date(date), { addSuffix: true });
};
// "now", "9m", "9h", "2d", "3w", then "Mar 4", for narrow lists.
const formatShortTime = (date: Date | string) => {
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / 60_000);
  const units: Array<[string, number]> = [
    ["m", 60],
    ["h", 24],
    ["d", 7],
    ["w", 5]
  ];

  let value = minutes;

  if (minutes < 1) return "now";

  for (const [unit, size] of units) {
    if (value < size) return `${value}${unit}`;

    value = Math.floor(value / size);
  }

  return format(new Date(date), "MMM d");
};
const formatDate = (date: Date | string) => format(new Date(date), "MMM d, yyyy");
const formatDateTime = (date: Date | string) => format(new Date(date), "MMM d, yyyy HH:mm:ss");
const formatDuration = (durationMs: number | null): string | null => {
  if (durationMs === null) return null;

  return durationMs < 1000 ? `${durationMs} ms` : `${(durationMs / 1000).toFixed(1)} s`;
};

export {
  formatCents,
  formatUSD,
  formatNumber,
  formatRelativeTime,
  formatShortTime,
  formatDate,
  formatDateTime,
  formatDuration
};
