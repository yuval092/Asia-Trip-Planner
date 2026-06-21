"use client";

import { useScoreStore } from "@/stores/scoreStore";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useUIStore } from "@/stores/uiStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { formatCost, countryFlag } from "@/lib/utils/format";
import { SUB_SCORE_LABELS, SUB_SCORE_DESCRIPTIONS } from "@/types";
import type { ScoringWeights, TravelRegion } from "@/types";
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell,
} from "recharts";
import { motion, useReducedMotion } from "framer-motion";
import { Sparkles, TrendingUp, TrendingDown, Lightbulb, Ban, AlertTriangle, HeartPulse, ShieldAlert, Syringe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { addDaysISO } from "@/lib/utils/date";
import { toast } from "sonner";

const SUB_SCORE_COLORS: Record<string, string> = {
  weather: "#10b981", transport: "#0891b2", cost: "#f59e0b", social: "#ec4899",
  activity: "#8b5cf6", diversity: "#0d9488", risk: "#ef4444", festival: "#eab308", visa: "#6366f1",
};

export function ScoreView() {
  const result = useScoreStore((s) => s.result);
  const bestSeen = useScoreStore((s) => s.bestSeen);
  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const settings = useItineraryStore((s) => s.settings);

  const total = Math.round(result.total * 100);
  const scoreColor = total >= 75 ? "text-emerald-500" : total >= 50 ? "text-amber-500" : "text-rose-500";
  const statusText = result.blocked ? "Blocked — resolve violations" : total >= 75 ? "Excellent" : total >= 50 ? "Solid baseline" : "Needs work";
  // A11y-15: skip the spring animation when the user prefers reduced motion.
  const prefersReducedMotion = useReducedMotion();

  const radarData = (Object.keys(SUB_SCORE_LABELS) as Array<keyof ScoringWeights>).map((key) => ({
    subject: SUB_SCORE_LABELS[key].slice(0, 4),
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

  function applyRecommendation(rec: typeof result.recommendations[0]) {
    // P1-10: re-read fresh state from the store on every call so that
    // applyAllRecommendations sees the result of the previous apply.
    const store = useItineraryStore.getState();
    const freshVisits = store.visits;
    const freshStart = store.tripStartDate;
    // Apply based on recommendation type
    if (rec.type === "TIMING_SHIFT") {
      store.setStartDate(addDaysISO(freshStart, rec.delta_days ?? 7)); // P2-38: use delta_days if present
    } else if (rec.type === "DURATION_ADJUST" && rec.affected_visit_ids[0]) {
      const visitId = rec.affected_visit_ids[0];
      const currentDuration = freshVisits.find((v) => v.visit_id === visitId)?.duration_days ?? 7;
      store.setVisitDuration(visitId, currentDuration + 3);
    } else if (rec.type === "REMOVE_REGION" && rec.affected_visit_ids[0]) {
      store.removeVisit(rec.affected_visit_ids[0]);
    } else if (rec.type === "ADD_REGION") {
      // P2-37: use target_region_id if the recommendation carries one
      const targetId = (rec as any).target_region_id as string | undefined;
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

  function applyAllRecommendations() {
    let applied = 0;
    for (const rec of result.recommendations) {
      try { applyRecommendation(rec); applied++; } catch { /* skip conflicting */ }
    }
    if (applied === 0) {
      toast.error("No recommendations could be applied — try adjusting your itinerary first.");
    } else if (applied < result.recommendations.length) {
      toast.info(`Applied ${applied} of ${result.recommendations.length} recommendations`);
    } else {
      toast.success(`Applied all ${applied} recommendation${applied === 1 ? "" : "s"}`);
    }
  }

  if (visits.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="text-center max-w-md">
          <div className="text-5xl mb-4">📊</div>
          <h2 className="font-heading text-2xl font-bold text-text-primary mb-2">No score yet</h2>
          <p className="text-text-secondary mb-6">Add regions to your itinerary to see your trip score.</p>
          <Button onClick={() => useUIStore.getState().setView("map")} className="brand-gradient text-white border-0">
            📍 Open Map
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Hero: score + radar */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-6 flex flex-col items-center justify-center min-h-[280px]"
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary mb-1">Total Score</div>
            {prefersReducedMotion ? (
              <div className={cn("text-7xl font-bold font-heading", scoreColor)}>
                {total}
              </div>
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
              {result.auxiliary.countries_visited} countries · {result.auxiliary.regions_visited} regions
            </div>
          </motion.div>

          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4 min-h-[280px]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary mb-2">9-Axis Radar</div>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="var(--surface-3)" />
                  <PolarAngleAxis dataKey="full" tick={{ fontSize: 9, fill: "var(--text-tertiary)" }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 8, fill: "var(--text-muted)" }} />
                  <Radar name="Current" dataKey="current" stroke="#e11d48" fill="#e11d48" fillOpacity={0.45} />
                  {bestSeen && (
                    <Radar name="Best seen" dataKey="best" stroke="#0891b2" fill="#0891b2" fillOpacity={0} strokeWidth={2} strokeDasharray="4 4" />
                  )}
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Constraints */}
        {(result.blockViolations.length > 0 || result.warnings.length > 0) && (
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" /> Constraints
            </h3>
            <div className="space-y-2">
              {result.blockViolations.map((v, i) => (
                <div key={`block-${i}`} className="flex items-start gap-2 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                  <Ban className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">{v.constraint_id}</div>
                    <div className="text-xs text-text-secondary">{v.message}</div>
                    {v.suggestion && <div className="text-[11px] text-text-tertiary mt-0.5">→ {v.suggestion}</div>}
                  </div>
                </div>
              ))}
              {result.warnings.map((v, i) => (
                <div key={`warn-${i}`} className="flex items-start gap-2 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">{v.constraint_id}</div>
                    <div className="text-xs text-text-secondary">{v.message}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* task4 — visual divider: hero → breakdown chapter */}
        <Separator className="bg-surface-3" />

        {/* Sub-score breakdown */}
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
                  <div className="w-10 text-right font-mono font-semibold text-text-primary">{item.value}</div>
                  <div className="w-12 text-right text-text-tertiary">w={item.weight}%</div>
                  <div className="w-14 text-right font-mono text-text-secondary">+{item.contribution}</div>
                </div>
                <div className="text-[10px] text-text-muted pl-27 opacity-0 group-hover:opacity-100 transition-opacity">
                  {SUB_SCORE_DESCRIPTIONS[item.key]}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* task4 — visual divider: breakdown → recommendations chapter.
            Rendered inside the conditional so we don't get a double-divider
            when there are no recommendations. */}
        {result.recommendations.length > 0 && <Separator className="bg-surface-3" />}

        {/* Recommendations */}
        {result.recommendations.length > 0 && (
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" /> Smart Recommendations
              </h3>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={applyAllRecommendations}>
                <Sparkles className="w-3 h-3 mr-1" /> Apply All
              </Button>
            </div>
            <div className="space-y-2">
              {result.recommendations.slice(0, 8).map((rec, i) => (
                <div key={i} className="flex items-start gap-2 p-3 rounded-lg bg-surface-1 border border-surface-3">
                  <div className="text-amber-500 mt-0.5">💡</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-text-primary">{rec.description}</div>
                    <div className="text-[11px] text-text-tertiary mt-0.5 flex items-center gap-2">
                      <span className="font-medium text-emerald-600">Est. impact: +{Math.round(rec.expected_score_delta * 100)} pts</span>
                      <span>·</span>
                      <Badge variant="outline" className="text-[9px] h-4 px-1">{rec.type.replace(/_/g, " ")}</Badge>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs shrink-0"
                    onClick={() => applyRecommendation(rec)}
                  >
                    Apply
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* task4 — visual divider: recommendations → trip metrics chapter */}
        <Separator className="bg-surface-3" />

        {/* Trip metrics */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3">Trip Metrics</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <MetricCard emoji="🛏️" label="Accommodation" value={formatCost(result.auxiliary.accommodation_cost_usd)} />
            <MetricCard emoji="🍔" label="Food" value={formatCost(result.auxiliary.food_cost_usd)} />
            <MetricCard emoji="✈️" label="Transport" value={formatCost(result.auxiliary.transport_cost_usd)} />
            <MetricCard emoji="🎯" label="Activities" value={formatCost(result.auxiliary.activity_cost_usd)} />
            <MetricCard emoji="🛂" label="Visa" value={formatCost(result.auxiliary.visa_cost_usd)} />
            <MetricCard emoji="💰" label="Total" value={formatCost(result.auxiliary.total_estimated_cost_usd)} highlight />
          </div>
          <div className="mt-4 pt-3 border-t border-surface-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-text-tertiary">Distance:</span>{" "}
              <span className="font-mono font-semibold text-text-primary">{result.auxiliary.total_distance_km.toLocaleString()} km</span>
            </div>
            <div>
              <span className="text-text-tertiary">Transit:</span>{" "}
              <span className="font-mono font-semibold text-text-primary">{result.auxiliary.transport_days}d {result.auxiliary.transport_legs} legs</span>
            </div>
            <div>
              <span className="text-text-tertiary">Peak days:</span>{" "}
              <span className="font-mono font-semibold text-text-primary">{result.auxiliary.peak_season_days}</span>
            </div>
            <div>
              <span className="text-text-tertiary">Backtracking:</span>{" "}
              <span className="font-mono font-semibold text-text-primary">{result.auxiliary.backtracking_index.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* task4 — visual divider: trip metrics → what-if chapter */}
        <Separator className="bg-surface-3" />

        {/* task9-health: Trip-wide health overview */}
        <HealthOverview />

        {/* task4 — visual divider: health → what-if chapter */}
        <Separator className="bg-surface-3" />

        {/* What-If analysis */}
        <WhatIfPanel />
      </div>
    </div>
  );
}

function MetricCard({ emoji, label, value, highlight }: { emoji: string; label: string; value: string; highlight?: boolean }) {
  return (
    <div className={cn("p-3 rounded-lg border", highlight ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900" : "bg-surface-1 border-surface-3")}>
      <div className="text-lg mb-0.5">{emoji}</div>
      <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">{label}</div>
      <div className="font-mono font-bold text-text-primary">{value}</div>
    </div>
  );
}

/** task9-health: Trip-wide Health Overview.
 *  Summarises the health profile of the current itinerary — average
 *  health_score, region-specific risks, and consolidated vaccination
 *  recommendations. Falls back to the legacy health_risk_score if a region
 *  has no new health_score field. */
function HealthOverview() {
  const visits = useItineraryStore((s) => s.visits);
  const data = getEffectiveDataBundle();

  // Resolve regions for visited region_ids.
  const visited: TravelRegion[] = visits
    .map((v) => data.regions[v.region_id])
    .filter((r): r is TravelRegion => !!r);

  if (visited.length === 0) return null;

  // Average health_score (1.0 = very safe, 0.0 = very risky). Falls back to
  // (1 - health_risk_score) so regions without the new field still contribute.
  const avgHealth =
    visited.reduce((s, r) => {
      const score = typeof r.health_score === "number" ? r.health_score : 1 - r.health_risk_score;
      return s + score;
    }, 0) / visited.length;

  const healthColor =
    avgHealth >= 0.75 ? "#10b981" : avgHealth >= 0.55 ? "#f59e0b" : "#ef4444";
  const healthLabel =
    avgHealth >= 0.85 ? "Very safe"
    : avgHealth >= 0.75 ? "Safe"
    : avgHealth >= 0.55 ? "Moderate risk"
    : avgHealth >= 0.45 ? "Elevated risk"
    : "High risk";

  // Collect all unique health_risks across visited regions.
  const riskCounts = new Map<string, number>();
  for (const r of visited) {
    for (const risk of r.health_risks ?? []) {
      riskCounts.set(risk, (riskCounts.get(risk) ?? 0) + 1);
    }
  }
  const aggregatedRisks = Array.from(riskCounts.entries())
    .sort((a, b) => b[1] - a[1]) // most-common first
    .slice(0, 8);

  // Collect unique vaccinations across visited regions.
  const vaccCounts = new Map<string, number>();
  for (const r of visited) {
    for (const v of r.vaccinations_recommended ?? []) {
      vaccCounts.set(v, (vaccCounts.get(v) ?? 0) + 1);
    }
  }
  const aggregatedVaccs = Array.from(vaccCounts.entries())
    .sort((a, b) => b[1] - a[1]) // most-recommended first
    .slice(0, 12);

  // Lowest-scoring region (the one to watch).
  const weakest = [...visited].sort((a, b) => {
    const sa = typeof a.health_score === "number" ? a.health_score : 1 - a.health_risk_score;
    const sb = typeof b.health_score === "number" ? b.health_score : 1 - b.health_risk_score;
    return sa - sb;
  })[0];
  const weakestScore =
    typeof weakest.health_score === "number"
      ? weakest.health_score
      : 1 - weakest.health_risk_score;

  return (
    <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
      <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
        <HeartPulse className="w-4 h-4 text-rose-500" /> Trip Health Overview
      </h3>

      {/* Average health score banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <div className="p-3 rounded-lg border bg-surface-1 border-surface-3">
          <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">Avg Health Score</div>
          <div className="text-2xl font-bold font-mono" style={{ color: healthColor }}>
            {Math.round(avgHealth * 100)}<span className="text-sm text-text-tertiary">/100</span>
          </div>
          <div className="text-[11px]" style={{ color: healthColor }}>{healthLabel}</div>
        </div>
        <div className="p-3 rounded-lg border bg-surface-1 border-surface-3">
          <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">Weakest Region</div>
          <div className="text-sm font-semibold text-text-primary">
            {weakest.emoji} {weakest.region_name}
          </div>
          <div className="text-[11px] font-mono" style={{ color: weakestScore >= 0.75 ? "#10b981" : weakestScore >= 0.55 ? "#f59e0b" : "#ef4444" }}>
            {Math.round(weakestScore * 100)}/100
          </div>
        </div>
        <div className="p-3 rounded-lg border bg-surface-1 border-surface-3">
          <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">Distinct Risks</div>
          <div className="text-2xl font-bold font-mono text-text-primary">{riskCounts.size}</div>
          <div className="text-[11px] text-text-tertiary">across {visited.length} region{visited.length === 1 ? "" : "s"}</div>
        </div>
      </div>

      {/* Aggregated risks */}
      {aggregatedRisks.length > 0 && (
        <div className="mb-4">
          <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold mb-2 flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" /> Specific Risks Across Your Trip
          </div>
          <ul className="space-y-1">
            {aggregatedRisks.map(([risk, count]) => (
              <li key={risk} className="flex items-start gap-2 text-xs text-text-secondary">
                <span className="text-amber-500 mt-0.5 shrink-0">⚠️</span>
                <span className="flex-1">{risk}</span>
                {count > 1 && (
                  <Badge className="bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-0 text-[9px]">
                    ×{count}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Aggregated vaccinations */}
      {aggregatedVaccs.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold mb-2 flex items-center gap-1">
            <Syringe className="w-3 h-3" /> Vaccinations for the Trip
          </div>
          <div className="flex flex-wrap gap-1.5">
            {aggregatedVaccs.map(([vacc, count]) => (
              <Badge
                key={vacc}
                className={cn(
                  "border-0 text-[11px]",
                  count >= visited.length
                    ? "bg-emerald-200 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100"
                    : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
                )}
              >
                <Syringe className="w-3 h-3 mr-1" /> {vacc}
                {count > 1 && <span className="ml-1 opacity-70">×{count}</span>}
              </Badge>
            ))}
          </div>
          <div className="text-[10px] text-text-muted mt-2">
            Consult a travel-health clinic 4–8 weeks before departure for a personalised vaccine schedule.
          </div>
        </div>
      )}
    </div>
  );
}

function WhatIfPanel() {
  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const settings = useItineraryStore((s) => s.settings);
  const result = useScoreStore((s) => s.result);
  const { computeNow } = useScoreStore();

  const currentTotal = Math.round(result.total * 100);

  // What if shift trip by +7 days
  const shiftScore = (() => {
    try {
      const shifted = addDaysISO(tripStartDate, 7);
      const r = computeNow(visits, shifted, settings);
      return Math.round(r.total * 100);
    } catch { return currentTotal; }
  })();

  // What if remove each visit
  const removeImpacts = visits.slice(0, 5).map((v) => {
    const reduced = visits.filter((x) => x.visit_id !== v.visit_id);
    const r = computeNow(reduced, tripStartDate, settings);
    return { visitId: v.visit_id, region: v.region_id, impact: Math.round(r.total * 100) - currentTotal };
  });

  return (
    <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
      <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-violet-500" /> What-If Analysis
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3 rounded-lg bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900">
          <div className="text-xs font-semibold text-violet-700 dark:text-violet-300 mb-1">Shift trip +7 days</div>
          <div className="text-2xl font-bold font-mono text-text-primary">
            {shiftScore}
            <span className="text-sm text-text-tertiary">/100</span>
            {shiftScore !== currentTotal && (
              <span className={cn("text-xs ml-2 font-semibold", shiftScore > currentTotal ? "text-emerald-600" : "text-rose-600")}>
                {shiftScore > currentTotal ? "+" : ""}{shiftScore - currentTotal}
              </span>
            )}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-surface-1 border border-surface-3">
          <div className="text-xs font-semibold text-text-secondary mb-2">Remove a region:</div>
          <div className="space-y-1">
            {removeImpacts.map((r) => (
              <div key={r.visitId} className="flex items-center justify-between text-xs">
                <span className="text-text-tertiary font-mono">{r.region}</span>
                <span className={cn("font-mono font-semibold", r.impact > 0 ? "text-emerald-600" : r.impact < 0 ? "text-rose-600" : "text-text-tertiary")}>
                  {r.impact > 0 ? "+" : ""}{r.impact}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
