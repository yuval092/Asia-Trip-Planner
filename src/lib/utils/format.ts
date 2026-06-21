// ───────────────────────────────────────────────────────────────────────────
// Formatter Utilities — cost, score, duration, etc.
// ───────────────────────────────────────────────────────────────────────────

/** Format a USD cost value with $ and comma separators. */
export function formatCost(usd: number): string {
  return `$${Math.round(usd).toLocaleString("en-US")}`;
}

/** Format a 0–1 score as a percentage string (e.g., "76%"). */
export function formatPercent(score: number, digits = 0): string {
  return `${(score * 100).toFixed(digits)}%`;
}

/** Format a 0–1 score as a 0–100 integer (e.g., "76"). */
export function formatScore100(score: number): string {
  return Math.round(score * 100).toString();
}

/** Format a number of hours as a duration string (e.g., "12h" or "1d 4h"). */
export function formatDuration(hours: number): string {
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = Math.floor(hours / 24);
  const remHours = Math.round(hours % 24);
  return remHours === 0 ? `${days}d` : `${days}d ${remHours}h`;
}

/** Format a number of days as a duration string. */
export function formatDays(days: number): string {
  if (days < 1) return "<1d";
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  const remDays = days % 30;
  return remDays === 0 ? `${months}mo` : `${months}mo ${remDays}d`;
}

/** Color class for a 0–1 score (Tailwind text color). */
export function scoreColor(score: number): string {
  if (score >= 0.75) return "text-emerald-600";
  if (score >= 0.5) return "text-amber-600";
  return "text-rose-600";
}

/** Background color class for a 0–1 score. */
export function scoreBgColor(score: number): string {
  if (score >= 0.75) return "bg-emerald-500";
  if (score >= 0.5) return "bg-amber-500";
  return "bg-rose-500";
}

/** Color class for a weather category. */
export function weatherCategoryColor(category: string): string {
  switch (category) {
    case "EXCELLENT":
      return "bg-emerald-100 text-emerald-700 border-emerald-200";
    case "GOOD":
      return "bg-lime-100 text-lime-700 border-lime-200";
    case "REASONABLE":
      return "bg-amber-100 text-amber-700 border-amber-200";
    case "NOT_RECOMMENDED":
      return "bg-rose-100 text-rose-700 border-rose-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

/** Color for a transport type (Tailwind classes). */
export function transportTypeColor(type: string): string {
  switch (type) {
    case "FERRY":
      return "#0ea5e9"; // sky-500 — water
    case "LAND_BORDER":
    case "LOCAL_BUS":
    case "SLEEPER_BUS":
    case "SLEEPER_TRAIN":
    case "TRAIN":
    case "SHARED_TAXI":
    case "SCOOTER_RENTAL":
      return "#16a34a"; // green-600 — land
    case "FLIGHT_CHEAP":
      return "#f97316"; // orange-500 — budget flight
    case "FLIGHT_EXPENSIVE":
      return "#dc2626"; // red-600 — expensive flight
    default:
      return "#64748b"; // slate-500
  }
}

/** Human-readable transport type label. */
export function transportTypeLabel(type: string): string {
  return type
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Emoji for a transport type. */
export function transportTypeEmoji(type: string): string {
  switch (type) {
    case "LAND_BORDER": return "🚗";
    case "LOCAL_BUS":
    case "SLEEPER_BUS": return "🚌";
    case "SLEEPER_TRAIN":
    case "TRAIN": return "🚆";
    case "FERRY": return "⛴";
    case "FLIGHT_CHEAP":
    case "FLIGHT_EXPENSIVE": return "✈";
    case "SCOOTER_RENTAL": return "🛵";
    case "SHARED_TAXI": return "🚕";
    default: return "🚌";
  }
}

/** Country flag emoji from country code. */
export function countryFlag(code: string): string {
  const flags: Record<string, string> = {
    TH: "🇹🇭", VN: "🇻🇳", IN: "🇮🇳", NP: "🇳🇵", PH: "🇵🇭",
    JP: "🇯🇵", ID: "🇮🇩", MN: "🇲🇳", CN: "🇨🇳", TW: "🇹🇼", LK: "🇱🇰",
    // v4.0 — beta-region countries
    LA: "🇱🇦", KH: "🇰🇭",
    GE: "🇬🇪", KG: "🇰🇬",
  };
  return flags[code] || "🏳️";
}

/** Country name from code. */
export function countryName(code: string): string {
  const names: Record<string, string> = {
    TH: "Thailand", VN: "Vietnam", IN: "India", NP: "Nepal", PH: "Philippines",
    JP: "Japan", ID: "Indonesia", MN: "Mongolia", CN: "China", TW: "Taiwan", LK: "Sri Lanka",
    // v4.0 — beta-region countries
    LA: "Laos", KH: "Cambodia",
    GE: "Georgia", KG: "Kyrgyzstan",
  };
  return names[code] || code;
}
