"use client";

/**
 * Task 7 — Score UI Improvements.
 *
 * Unified "Analysis" view that merges the previously separate Score, Weather,
 * Transport, and Budget views into a single tab with a sub-sidebar (matching
 * the SettingsView pattern). The four sub-sections are:
 *
 *   • Overview   — improved ScoreView (insights panel, smart suggestions,
 *                  better radar chart, sub-score breakdown bars)
 *   • Weather    — renders the existing WeatherView as-is
 *   • Transport  — renders the existing TransportView as-is
 *   • Budget     — renders the existing BudgetView as-is, followed by an
 *                  additional "What-if extend by 1 week" scenario panel
 *
 * The individual view components (ScoreView, WeatherView, TransportView,
 * BudgetView) are kept intact so existing tests and direct-render paths
 * continue to work. Only the sidebar nav replaces the four entries with a
 * single "Analysis" entry — see Sidebar.tsx.
 */

import { useState } from "react";
import { cn } from "@/lib/utils";
import { useScoreStore } from "@/stores/scoreStore";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useUIStore } from "@/stores/uiStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { formatCost } from "@/lib/utils/format";
import { SUB_SCORE_LABELS, SUB_SCORE_DESCRIPTIONS } from "@/types";
import type { ScoringWeights, Recommendation, RecommendationType } from "@/types";
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  ResponsiveContainer,
} from "recharts";
import { motion, useReducedMotion } from "framer-motion";
import {
  Sparkles, TrendingUp, Lightbulb, Ban, AlertTriangle,
  Gauge, CloudSun, Bus, Wallet, ArrowUpRight, ArrowDownRight,
  Info, Target, CalendarClock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { addDaysISO, parseISO } from "@/lib/utils/date";
import { toast } from "sonner";
import { WeatherView } from "./WeatherView";
import { TransportView } from "./TransportView";
import { BudgetView } from "./BudgetView";

// ── Sub-sidebar definition ────────────────────────────────────────────────
const SECTIONS = [
  { key: "overview", label: "Overview", icon: Gauge, emoji: "📊" },
  { key: "weather", label: "Weather", icon: CloudSun, emoji: "🌤️" },
  { key: "transport", label: "Transport", icon: Bus, emoji: "🚌" },
  { key: "budget", label: "Budget", icon: Wallet, emoji: "💰" },
] as const;

type SectionKey = (typeof SECTIONS)[number]["key"];

// ── Sub-score colour palette (mirrors ScoreView) ──────────────────────────
const SUB_SCORE_COLORS: Record<string, string> = {
  weather: "#10b981", transport: "#0891b2", cost: "#f59e0b", social: "#ec4899",
  activity: "#8b5cf6", diversity: "#0d9488", risk: "#ef4444", festival: "#eab308", visa: "#6366f1",
};

// ── "Why this matters" copy per recommendation type ───────────────────────
const WHY_THIS_MATTERS: Record<RecommendationType, string> = {
  TIMING_SHIFT:
    "Shifting your trip dates can dramatically improve weather alignment and reduce seasonal risks — small calendar moves often yield the biggest score gains.",
  DURATION_ADJUST:
    "Spending more time in high-value regions extracts more value per transport dollar, while shorter stops in low-value regions trim cost without losing coverage.",
  REMOVE_REGION:
    "Removing underperforming regions tightens your route, reduces transport costs, and frees budget for higher-value stops.",
  ADD_REGION:
    "Adding complementary regions boosts diversity and activity coverage — especially valuable when current stops cluster in similar climates.",
  ROUTE_SWAP:
    "Reordering visits reduces backtracking and transit time, which lowers transport cost and days spent in transit.",
};

export function AnalysisView() {
  const [active, setActive] = useState<SectionKey>("overview");

  return (
    <div className="h-full flex bg-app">
      {/* Sub-sidebar — mirrors SettingsView pattern */}
      <aside className="w-48 shrink-0 border-r border-surface-3 bg-surface-0 p-2 hidden sm:block">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.key}
              onClick={() => setActive(s.key)}
              aria-current={active === s.key ? "page" : undefined}
              className={cn(
                "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors mb-0.5",
                active === s.key
                  ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold"
                  : "text-text-secondary hover:bg-surface-2",
              )}
            >
              <Icon className="w-4 h-4" />
              {s.label}
            </button>
          );
        })}

        <div className="mt-4 px-3 py-2 rounded-lg bg-surface-1 text-[10px] text-text-tertiary leading-relaxed">
          <div className="font-semibold text-text-secondary mb-1">Analysis</div>
          Unified score, weather, transport, and budget insights — switch sub-sections above.
        </div>
      </aside>

      {/* Content */}
      <div className="flex-1 overflow-hidden min-w-0 flex flex-col">
        {/* Mobile sub-section selector */}
        <select
          value={active}
          onChange={(e) => setActive(e.target.value as SectionKey)}
          className="sm:hidden m-3 p-2 border border-surface-3 rounded-lg bg-surface-0 text-text-primary text-sm shrink-0"
          aria-label="Analysis sub-section"
        >
          {SECTIONS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.emoji} {s.label}
            </option>
          ))}
        </select>

        <div className="flex-1 min-h-0">
          {active === "overview" && <OverviewSection />}
          {active === "weather" && <WeatherView />}
          {active === "transport" && <TransportView />}
          {active === "budget" && <BudgetSection />}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Overview section — improved ScoreView
// ───────────────────────────────────────────────────────────────────────────

function OverviewSection() {
  const result = useScoreStore((s) => s.result);
  const bestSeen = useScoreStore((s) => s.bestSeen);
  const visits = useItineraryStore((s) => s.visits);
  const settings = useItineraryStore((s) => s.settings);

  const total = Math.round(result.total * 100);
  const scoreColor =
    total >= 75 ? "text-emerald-500" : total >= 50 ? "text-amber-500" : "text-rose-500";
  const statusText = result.blocked
    ? "Blocked — resolve violations"
    : total >= 75
      ? "Excellent"
      : total >= 50
        ? "Solid baseline"
        : "Needs work";
  const prefersReducedMotion = useReducedMotion();

  // Radar data — use the FULL label (not sliced) and a stronger tick fill
  // for better contrast against the polar grid.
  const radarData = (Object.keys(SUB_SCORE_LABELS) as Array<keyof ScoringWeights>).map((key) => ({
    subject: SUB_SCORE_LABELS[key],
    full: SUB_SCORE_LABELS[key],
    current: Math.round(result[key] * 100),
    best: bestSeen ? Math.round(bestSeen[key] * 100) : 0,
  }));

  const breakdownData = (Object.keys(SUB_SCORE_LABELS) as Array<keyof ScoringWeights>).map((key) => ({
    name: SUB_SCORE_LABELS[key],
    key,
    value: Math.round(result[key] * 100),
    weight: Math.round(settings.weights[key] * 100),
    contribution: Math.round(result[key] * settings.weights[key] * 100),
    color: SUB_SCORE_COLORS[key],
  }));

  // ── Insights extraction ─────────────────────────────────────────────────
  const insights = buildInsights(result, visits.length);

  // ── Top 3 recommendations (sorted by priority) ──────────────────────────
  const topRecs = [...result.recommendations]
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 3);

  if (visits.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8 overflow-y-auto">
        <div className="text-center max-w-md">
          <div className="text-5xl mb-4">📈</div>
          <h2 className="font-heading text-2xl font-bold text-text-primary mb-2">
            No analysis yet
          </h2>
          <p className="text-text-secondary mb-6">
            Add regions to your itinerary to see score insights, smart suggestions, and a unified
            view of weather, transport, and budget.
          </p>
          <Button
            onClick={() => useUIStore.getState().setView("map")}
            className="brand-gradient text-white border-0"
          >
            📍 Open Map
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Hero: total score + improved radar */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-6 flex flex-col items-center justify-center min-h-[280px]"
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary mb-1">
              Total Score
            </div>
            {prefersReducedMotion ? (
              <div className={cn("text-7xl font-bold font-heading", scoreColor)}>{total}</div>
            ) : (
              <motion.div
                key={total}
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 200 }}
                className={cn("text-7xl font-bold font-heading", scoreColor)}
              >
                {total}
              </motion.div>
            )}
            <div className="text-sm text-text-tertiary mb-3">/ 100</div>
            <div className={cn("text-sm font-semibold", scoreColor)}>{statusText}</div>
            {bestSeen && (
              <div className="mt-3 text-xs text-text-tertiary flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                Best seen: {Math.round(bestSeen.total * 100)}/100
              </div>
            )}
            <div className="mt-2 text-xs text-text-muted">
              {result.auxiliary.countries_visited} countries · {result.auxiliary.regions_visited}{" "}
              regions
            </div>
          </motion.div>

          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4 min-h-[280px]">
            <div className="flex items-center justify-between mb-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
                9-Axis Radar
              </div>
              {bestSeen && (
                <div className="flex items-center gap-3 text-[10px]">
                  <span className="flex items-center gap-1 text-text-secondary">
                    <span className="w-2 h-2 rounded-full bg-rose-600" /> Current
                  </span>
                  <span className="flex items-center gap-1 text-text-secondary">
                    <span className="w-2 h-2 rounded-full bg-cyan-600" /> Best seen
                  </span>
                </div>
              )}
            </div>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} outerRadius="75%">
                  <PolarGrid stroke="var(--surface-3)" />
                  {/* Improved: full labels, larger font, stronger contrast (secondary vs tertiary) */}
                  <PolarAngleAxis
                    dataKey="full"
                    tick={{ fontSize: 11, fill: "var(--text-secondary)", fontWeight: 500 }}
                  />
                  <PolarRadiusAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 9, fill: "var(--text-muted)" }}
                    stroke="var(--surface-3)"
                  />
                  <Radar
                    name="Current"
                    dataKey="current"
                    stroke="#e11d48"
                    fill="#e11d48"
                    fillOpacity={0.45}
                    strokeWidth={2}
                  />
                  {bestSeen && (
                    <Radar
                      name="Best seen"
                      dataKey="best"
                      stroke="#0891b2"
                      fill="#0891b2"
                      fillOpacity={0}
                      strokeWidth={2}
                      strokeDasharray="4 4"
                    />
                  )}
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* ── Insights panel ───────────────────────────────────────────── */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
            <Info className="w-4 h-4 text-cyan-500" /> Insights
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {insights.map((ins, i) => (
              <InsightRow key={i} insight={ins} />
            ))}
          </div>
        </div>

        {/* ── Constraints (only if any) ────────────────────────────────── */}
        {(result.blockViolations.length > 0 || result.warnings.length > 0) && (
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" /> Constraints
            </h3>
            <div className="space-y-2">
              {result.blockViolations.map((v, i) => (
                <div
                  key={`block-${i}`}
                  className="flex items-start gap-2 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900"
                >
                  <Ban className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                      {v.constraint_id}
                    </div>
                    <div className="text-xs text-text-secondary">{v.message}</div>
                    {v.suggestion && (
                      <div className="text-[11px] text-text-tertiary mt-0.5">→ {v.suggestion}</div>
                    )}
                  </div>
                </div>
              ))}
              {result.warnings.map((v, i) => (
                <div
                  key={`warn-${i}`}
                  className="flex items-start gap-2 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                      {v.constraint_id}
                    </div>
                    <div className="text-xs text-text-secondary">{v.message}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <Separator className="bg-surface-3" />

        {/* ── Smart Suggestions (top 3, with Apply + Why this matters) ─── */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-500" /> Smart Suggestions
            </h3>
            <Badge variant="outline" className="text-[10px] h-5">
              Top {topRecs.length} of {result.recommendations.length}
            </Badge>
          </div>

          {topRecs.length === 0 ? (
            <div className="text-xs text-text-tertiary text-center py-6">
              No suggestions — your itinerary is already well-tuned. Try the Optimizer for deeper
              exploration.
            </div>
          ) : (
            <div className="space-y-3">
              {topRecs.map((rec, i) => (
                <SuggestionCard
                  key={i}
                  rec={rec}
                  rank={i + 1}
                  onApply={() => {
                    applyRecommendation(rec);
                    toast.success(`Applied suggestion #${i + 1}`, {
                      description: rec.description,
                    });
                  }}
                />
              ))}
            </div>
          )}
        </div>

        <Separator className="bg-surface-3" />

        {/* ── Sub-score breakdown bars ─────────────────────────────────── */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3">Sub-Score Breakdown</h3>
          <div className="space-y-2">
            {breakdownData.map((item) => (
              <div key={item.key} className="group">
                <div className="flex items-center gap-3 text-xs mb-1">
                  <div className="w-24 font-medium text-text-primary">{item.name}</div>
                  <div className="flex-1 h-2.5 bg-surface-2 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${item.value}%` }}
                      transition={{ duration: 0.5 }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                  </div>
                  <div className="w-10 text-right font-mono font-semibold text-text-primary">
                    {item.value}
                  </div>
                  <div className="w-12 text-right text-text-tertiary">w={item.weight}%</div>
                  <div className="w-14 text-right font-mono text-text-secondary">
                    +{item.contribution}
                  </div>
                </div>
                <div className="text-[10px] text-text-muted pl-27 opacity-0 group-hover:opacity-100 transition-opacity">
                  {SUB_SCORE_DESCRIPTIONS[item.key]}
                </div>
              </div>
            ))}
          </div>
        </div>

        <Separator className="bg-surface-3" />

        {/* ── Trip metrics ─────────────────────────────────────────────── */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3">Trip Metrics</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <MetricCard
              emoji="🛏️"
              label="Accommodation"
              value={formatCost(result.auxiliary.accommodation_cost_usd)}
            />
            <MetricCard emoji="🍔" label="Food" value={formatCost(result.auxiliary.food_cost_usd)} />
            <MetricCard
              emoji="✈️"
              label="Transport"
              value={formatCost(result.auxiliary.transport_cost_usd)}
            />
            <MetricCard
              emoji="🎯"
              label="Activities"
              value={formatCost(result.auxiliary.activity_cost_usd)}
            />
            <MetricCard emoji="🛂" label="Visa" value={formatCost(result.auxiliary.visa_cost_usd)} />
            <MetricCard
              emoji="💰"
              label="Total"
              value={formatCost(result.auxiliary.total_estimated_cost_usd)}
              highlight
            />
          </div>
          <div className="mt-4 pt-3 border-t border-surface-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-text-tertiary">Distance:</span>{" "}
              <span className="font-mono font-semibold text-text-primary">
                {result.auxiliary.total_distance_km.toLocaleString()} km
              </span>
            </div>
            <div>
              <span className="text-text-tertiary">Transit:</span>{" "}
              <span className="font-mono font-semibold text-text-primary">
                {result.auxiliary.transport_days}d {result.auxiliary.transport_legs} legs
              </span>
            </div>
            <div>
              <span className="text-text-tertiary">Peak days:</span>{" "}
              <span className="font-mono font-semibold text-text-primary">
                {result.auxiliary.peak_season_days}
              </span>
            </div>
            <div>
              <span className="text-text-tertiary">Backtracking:</span>{" "}
              <span className="font-mono font-semibold text-text-primary">
                {result.auxiliary.backtracking_index.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Insights ──────────────────────────────────────────────────────────────

type InsightTone = "positive" | "negative" | "neutral" | "warning";

interface Insight {
  icon: React.ComponentType<{ className?: string }>;
  tone: InsightTone;
  title: string;
  body: string;
}

/**
 * Extract headline insights from the current ScoreResult.
 *
 * These five insights are required by Task 7:
 *   1. Biggest strength (highest sub-score)
 *   2. Biggest weakness (lowest sub-score)
 *   3. Peak-season coverage (X of Y stops during peak months)
 *   4. Transport share of total budget
 *   5. Hard-constraint violation count
 */
function buildInsights(
  result: ReturnType<typeof useScoreStore.getState>["result"],
  visitCount: number,
): Insight[] {
  const subs = (Object.keys(SUB_SCORE_LABELS) as Array<keyof ScoringWeights>).map((key) => ({
    key,
    label: SUB_SCORE_LABELS[key],
    value: Math.round(result[key] * 100),
  }));

  const strongest = subs.reduce((a, b) => (b.value > a.value ? b : a), subs[0]);
  const weakest = subs.reduce((a, b) => (b.value < a.value ? b : a), subs[0]);

  const aux = result.auxiliary;
  const totalCost = Math.max(1, aux.total_estimated_cost_usd);
  const transportPct = Math.round((aux.transport_cost_usd / totalCost) * 100);

  // Peak-season stops — count visits whose start month is in the region's
  // peak_months list (using effective data bundle).
  let peakStops = 0;
  try {
    const data = getEffectiveDataBundle();
    const visits = useItineraryStore.getState().visits;
    for (const v of visits) {
      const region = data.regions[v.region_id];
      if (!region) continue;
      const startMonth = parseISO(v.start_date || useItineraryStore.getState().tripStartDate).getMonth() + 1;
      if (region.peak_months.includes(startMonth)) peakStops++;
    }
  } catch {
    // ignore — fall back to peak-season days
  }

  const blockCount = result.blockViolations.length;

  return [
    {
      icon: ArrowUpRight,
      tone: "positive",
      title: "Biggest strength",
      body: `${strongest.label} (${strongest.value}/100) — your trip's strongest dimension. Keep doing what you're doing here.`,
    },
    {
      icon: ArrowDownRight,
      tone: "negative",
      title: "Biggest weakness",
      body:
        weakest.value === 0
          ? `${weakest.label} (0/100) — no signal yet. Add or extend visits that improve this axis.`
          : `${weakest.label} (${weakest.value}/100) — the lowest-scoring axis. Targeted changes here yield the biggest score gains.`,
    },
    {
      icon: CalendarClock,
      tone: peakStops > 0 ? "positive" : "neutral",
      title: "Peak-season coverage",
      body:
        visitCount > 0
          ? `Visiting during peak season for ${peakStops} of your ${visitCount} stop${visitCount === 1 ? "" : "s"}${peakStops > 0 ? " — ideal weather window." : "."}`
          : "Add regions to see peak-season alignment.",
    },
    {
      icon: Wallet,
      tone: transportPct > 30 ? "warning" : transportPct > 15 ? "neutral" : "positive",
      title: "Transport budget share",
      body: `Transport is ${transportPct}% of your total cost (${formatCost(aux.transport_cost_usd)} of ${formatCost(aux.total_estimated_cost_usd)}).${transportPct > 30 ? " Consider route tightening." : ""}`,
    },
    {
      icon: blockCount > 0 ? Ban : Target,
      tone: blockCount > 0 ? "negative" : "positive",
      title: "Constraint violations",
      body:
        blockCount > 0
          ? `${blockCount} hard constraint violation${blockCount === 1 ? "" : "s"} need attention before this itinerary can be scored cleanly.`
          : `No hard constraint violations — your itinerary is scoreable and clean.`,
    },
  ];
}

function InsightRow({ insight }: { insight: Insight }) {
  const Icon = insight.icon;
  const toneStyles: Record<InsightTone, string> = {
    positive: "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900",
    negative: "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900",
    warning: "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900",
    neutral: "bg-surface-1 border-surface-3",
  };
  const iconColor: Record<InsightTone, string> = {
    positive: "text-emerald-600",
    negative: "text-rose-600",
    warning: "text-amber-600",
    neutral: "text-text-tertiary",
  };
  return (
    <div className={cn("flex items-start gap-2.5 p-2.5 rounded-lg border", toneStyles[insight.tone])}>
      <Icon className={cn("w-4 h-4 mt-0.5 shrink-0", iconColor[insight.tone])} />
      <div className="flex-1 min-w-0">
        <div className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
          {insight.title}
        </div>
        <div className="text-xs text-text-secondary leading-relaxed">{insight.body}</div>
      </div>
    </div>
  );
}

// ── Smart suggestion card ─────────────────────────────────────────────────

function SuggestionCard({
  rec,
  rank,
  onApply,
}: {
  rec: Recommendation;
  rank: number;
  onApply: () => void;
}) {
  const impact = Math.round(rec.expected_score_delta * 100);
  const why = WHY_THIS_MATTERS[rec.type] ?? "Improving this aspect of your trip will raise the overall score.";

  return (
    <div className="flex flex-col sm:flex-row sm:items-start gap-3 p-3 rounded-lg bg-surface-1 border border-surface-3">
      {/* Rank + impact badge */}
      <div className="flex sm:flex-col items-center sm:items-start gap-2 sm:gap-0.5 shrink-0 sm:w-16">
        <div className="flex items-center justify-center w-7 h-7 rounded-full brand-gradient text-white text-xs font-bold">
          {rank}
        </div>
        <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-bold sm:mt-1">
          Impact
        </div>
        <div className="text-sm font-mono font-bold text-emerald-600">+{impact} pts</div>
      </div>

      {/* Description + why this matters */}
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="outline" className="text-[9px] h-4 px-1">
            {rec.type.replace(/_/g, " ")}
          </Badge>
          {rec.priority === 1 && (
            <Badge className="text-[9px] h-4 px-1 bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
              Top priority
            </Badge>
          )}
        </div>
        <div className="text-sm text-text-primary">{rec.description}</div>
        <div className="flex items-start gap-1.5 p-2 rounded-md bg-surface-0 border border-surface-3">
          <Sparkles className="w-3 h-3 text-amber-500 mt-0.5 shrink-0" />
          <div className="text-[11px] text-text-tertiary leading-relaxed">
            <span className="font-semibold text-text-secondary">Why this matters:</span> {why}
          </div>
        </div>
      </div>

      {/* Apply button */}
      <div className="shrink-0">
        <Button size="sm" className="h-8 text-xs brand-gradient text-white border-0" onClick={onApply}>
          Apply
        </Button>
      </div>
    </div>
  );
}

// ── Recommendation applier (mirrors ScoreView's logic) ────────────────────

function applyRecommendation(rec: Recommendation) {
  // Re-read fresh state on every call so consecutive applies see prior results.
  const store = useItineraryStore.getState();
  const freshVisits = store.visits;
  const freshStart = store.tripStartDate;

  if (rec.type === "TIMING_SHIFT") {
    store.setStartDate(addDaysISO(freshStart, rec.delta_days ?? 7));
  } else if (rec.type === "DURATION_ADJUST" && rec.affected_visit_ids[0]) {
    const visitId = rec.affected_visit_ids[0];
    const currentDuration = freshVisits.find((v) => v.visit_id === visitId)?.duration_days ?? 7;
    store.setVisitDuration(visitId, currentDuration + 3);
  } else if (rec.type === "REMOVE_REGION" && rec.affected_visit_ids[0]) {
    store.removeVisit(rec.affected_visit_ids[0]);
  } else if (rec.type === "ADD_REGION") {
    const targetId = rec.target_region_id;
    const candidate = targetId
      ? REGION_LIST.find((r) => r.region_id === targetId)
      : REGION_LIST.find((r) => !freshVisits.some((v) => v.region_id === r.region_id));
    if (candidate) store.addVisit(candidate.region_id);
  } else if (rec.type === "ROUTE_SWAP" && rec.affected_visit_ids.length >= 2) {
    const newVisits = [...freshVisits];
    const i = newVisits.findIndex((v) => v.visit_id === rec.affected_visit_ids[0]);
    const j = newVisits.findIndex((v) => v.visit_id === rec.affected_visit_ids[1]);
    if (i >= 0 && j >= 0) {
      [newVisits[i], newVisits[j]] = [newVisits[j], newVisits[i]];
      store.loadItinerary(newVisits, freshStart);
    }
  }
}

// ── Trip metrics helper ───────────────────────────────────────────────────

function MetricCard({
  emoji,
  label,
  value,
  highlight,
}: {
  emoji: string;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "p-3 rounded-lg border",
        highlight
          ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900"
          : "bg-surface-1 border-surface-3",
      )}
    >
      <div className="text-lg mb-0.5">{emoji}</div>
      <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">
        {label}
      </div>
      <div className="font-mono font-bold text-text-primary">{value}</div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Budget section — renders BudgetView + extra "extend by 1 week" what-if
// ───────────────────────────────────────────────────────────────────────────

function BudgetSection() {
  return (
    <div className="h-full overflow-y-auto bg-app">
      {/* Existing BudgetView content (includes cost-per-country + cumulative
          spending burn-rate chart) */}
      <BudgetView />
      {/* Additional what-if scenario required by Task 7 */}
      <ExtendByOneWeekPanel />
    </div>
  );
}

/**
 * "What if I extend by 1 week?" scenario.
 *
 * Adds 7 days to the last visit's duration and recomputes the projected cost
 * using the same per-day formula as the scoring engine (dorm + food +
 * activities). Shows the projected new total, daily average, and budget
 * health delta so the user can decide whether an extra week is affordable.
 */
function ExtendByOneWeekPanel() {
  const visits = useItineraryStore((s) => s.visits);
  const budget = useItineraryStore((s) => s.settings.budget_usd);
  const result = useScoreStore((s) => s.result);
  const data = getEffectiveDataBundle();

  if (visits.length === 0) return null;

  const lastVisit = visits[visits.length - 1];
  const lastRegion = data.regions[lastVisit.region_id];
  const lastCost = data.costs[lastVisit.region_id];
  if (!lastRegion || !lastCost) return null;

  // Per-day cost at the last region (dorm + food + activities — matches the
  // scoring engine's per-region cost formula).
  const dorm = (lastCost.dorm_usd[0] + lastCost.dorm_usd[1]) / 2;
  const food = (lastCost.food_usd[0] + lastCost.food_usd[1]) / 2;
  const act = (lastCost.activities_usd[0] + lastCost.activities_usd[1]) / 2;
  const dailyAtLast = dorm + food + act;
  const extraWeekCost = Math.round(dailyAtLast * 7);

  const currentTotal = result.auxiliary.total_estimated_cost_usd;
  const projectedTotal = currentTotal + extraWeekCost;
  const totalDays = visits.reduce((s, v) => s + v.duration_days + v.gap_days_before, 0);
  const projectedDays = totalDays + 7;
  const currentDaily = totalDays > 0 ? currentTotal / totalDays : 0;
  const projectedDaily = projectedDays > 0 ? projectedTotal / projectedDays : 0;

  const currentPct = budget > 0 ? (currentTotal / budget) * 100 : 100;
  const projectedPct = budget > 0 ? (projectedTotal / budget) * 100 : 100;

  const overBudget = projectedTotal > budget;
  const deltaPct = projectedPct - currentPct;

  function applyExtend() {
    useItineraryStore.getState().setVisitDuration(lastVisit.visit_id, lastVisit.duration_days + 7);
    toast.success("Extended trip by 1 week", {
      description: `${lastRegion.region_name} now ${lastVisit.duration_days + 7} days (+$${extraWeekCost.toLocaleString()})`,
    });
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-8 -mt-2">
      <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
        <h3 className="text-sm font-semibold text-text-primary mb-1 flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-violet-500" /> What-if: Extend by 1 Week
        </h3>
        <p className="text-xs text-text-tertiary mb-3">
          Adds 7 days to your last stop (
          <span className="font-medium text-text-secondary">{lastRegion.region_name}</span>) at its
          current per-day cost ({formatCost(dailyAtLast)}/day).
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
          <DeltaStat label="Extra cost" value={formatCost(extraWeekCost)} delta={`+7 days`} tone="neutral" />
          <DeltaStat
            label="New total"
            value={formatCost(projectedTotal)}
            delta={`+${formatCost(extraWeekCost)}`}
            tone="negative"
          />
          <DeltaStat
            label="New daily avg"
            value={formatCost(projectedDaily)}
            delta={`${projectedDaily > currentDaily ? "+" : ""}${formatCost(projectedDaily - currentDaily)}`}
            tone={projectedDaily > currentDaily ? "negative" : "positive"}
          />
          <DeltaStat
            label="Budget usage"
            value={`${projectedPct.toFixed(0)}%`}
            delta={`${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(0)}%`}
            tone={overBudget ? "negative" : "warning"}
          />
        </div>

        {/* Budget bar comparison */}
        <div className="space-y-2 mb-3">
          <div>
            <div className="flex items-center justify-between text-[10px] text-text-tertiary font-bold uppercase tracking-wider mb-1">
              <span>Current</span>
              <span>{currentPct.toFixed(0)}% of budget</span>
            </div>
            <div className="h-3 bg-surface-2 rounded-full overflow-hidden border border-surface-3">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, currentPct)}%`,
                  backgroundColor: overBudget ? "#dc2626" : currentPct > 90 ? "#f59e0b" : "#10b981",
                }}
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between text-[10px] text-text-tertiary font-bold uppercase tracking-wider mb-1">
              <span>After +1 week</span>
              <span>{projectedPct.toFixed(0)}% of budget</span>
            </div>
            <div className="h-3 bg-surface-2 rounded-full overflow-hidden border border-surface-3">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, projectedPct)}%`,
                  backgroundColor: overBudget ? "#dc2626" : projectedPct > 90 ? "#f59e0b" : "#10b981",
                }}
              />
            </div>
          </div>
        </div>

        {overBudget && (
          <div className="mb-3 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300">
            ⚠ Extending by a week would push you {formatCost(projectedTotal - budget)} over budget.
            Consider trimming a different stop or raising your budget first.
          </div>
        )}

        <Button
          size="sm"
          onClick={applyExtend}
          className="h-8 text-xs brand-gradient text-white border-0"
        >
          <CalendarClock className="w-3.5 h-3.5 mr-1.5" /> Apply: Extend last stop by 7 days
        </Button>
      </div>
    </div>
  );
}

function DeltaStat({
  label,
  value,
  delta,
  tone,
}: {
  label: string;
  value: string;
  delta: string;
  tone: "positive" | "negative" | "neutral" | "warning";
}) {
  const toneStyles: Record<typeof tone, string> = {
    positive: "text-emerald-600",
    negative: "text-rose-600",
    warning: "text-amber-600",
    neutral: "text-text-tertiary",
  };
  return (
    <div className="p-2.5 rounded-lg bg-surface-1 border border-surface-3">
      <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-bold">{label}</div>
      <div className="font-mono font-bold text-text-primary text-base">{value}</div>
      <div className={cn("text-[11px] font-semibold", toneStyles[tone])}>{delta}</div>
    </div>
  );
}
