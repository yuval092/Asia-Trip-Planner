"use client";

import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { formatCost, countryFlag, countryName } from "@/lib/utils/format";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, LineChart, Line, CartesianGrid, Legend,
} from "recharts";
import { useState } from "react";
import { cn } from "@/lib/utils";

// Country color palette — mirrors MapView so per-region chart bars match the map pins.
const COUNTRY_COLORS: Record<string, string> = {
  TH: "#e11d48", VN: "#059669", IN: "#ea580c", NP: "#92400e", PH: "#0891b2",
  JP: "#db2777", ID: "#7c3aed", MN: "#0d9488", CN: "#b45309", TW: "#be185d", LK: "#15803d",
  LA: "#4d7c0f", KH: "#b91c1c",
  GE: "#166534", KG: "#a16207",
};
function countryColor(code: string): string {
  return COUNTRY_COLORS[code] || "#64748b";
}

export function BudgetView() {
  const visits = useItineraryStore((s) => s.visits);
  const budget = useItineraryStore((s) => s.settings.budget_usd);
  const result = useScoreStore((s) => s.result);
  const [scenario, setScenario] = useState(0); // accommodation cut %
  const [categoryDrilldown, setCategoryDrilldown] = useState<string | null>(null);

  const data = getEffectiveDataBundle();

  if (visits.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="text-center max-w-md">
          <div className="text-5xl mb-4">💰</div>
          <h2 className="font-heading text-2xl font-bold text-text-primary mb-2">No budget data yet</h2>
          <p className="text-text-secondary">Add regions to your itinerary to see cost breakdowns, charts, and budget health.</p>
        </div>
      </div>
    );
  }

  const aux = result.auxiliary;
  const total = aux.total_estimated_cost_usd;
  const totalDays = visits.reduce((s, v) => s + v.duration_days + v.gap_days_before, 0);
  const dailyAvg = totalDays > 0 ? total / totalDays : 0;

  const categoryData = [
    { name: "Accommodation", key: "accommodation", value: aux.accommodation_cost_usd, color: "#0891b2", emoji: "🛏️" },
    { name: "Food", key: "food", value: aux.food_cost_usd, color: "#f59e0b", emoji: "🍔" },
    { name: "Transport", key: "transport", value: aux.transport_cost_usd, color: "#10b981", emoji: "✈️" },
    { name: "Activities", key: "activities", value: aux.activity_cost_usd, color: "#8b5cf6", emoji: "🎯" },
    { name: "Visa", key: "visa", value: aux.visa_cost_usd, color: "#ec4899", emoji: "🛂" },
  ];

  // Per-region cost + breakdown (for stacked bar).
  // `cost` and `daily` use the same formula as the scoring engine (dorm + food +
  // activities) so the per-region totals are consistent with aux.total_estimated_cost_usd.
  // Local transit is shown in the stacked-bar breakdown but is NOT included in the
  // scoring engine's total cost (it's an informational sub-item).
  const regionCostData = visits.map((v) => {
    const region = data.regions[v.region_id];
    const cost = data.costs[v.region_id];
    if (!region || !cost) return null;
    const days = v.duration_days;
    const accommodation = ((cost.dorm_usd[0] + cost.dorm_usd[1]) / 2) * days;
    const food = ((cost.food_usd[0] + cost.food_usd[1]) / 2) * days;
    const transport = ((cost.local_transport_usd[0] + cost.local_transport_usd[1]) / 2) * days;
    const activities = ((cost.activities_usd[0] + cost.activities_usd[1]) / 2) * days;
    // Per-region cost matches the scoring engine: dorm + food + activities
    // (local transit is excluded from the scored total).
    const regionCost = accommodation + food + activities;
    const dailyAvg2 = days > 0 ? regionCost / days : 0;
    // Allocate visa proportionally to this region's share of scored non-visa cost
    const totalNonVisa = Math.max(1, total - aux.visa_cost_usd);
    const visa = (regionCost / totalNonVisa) * aux.visa_cost_usd;
    return {
      name: region.region_name,
      id: region.region_id,
      flag: countryFlag(region.country_code),
      country: region.country_code,
      cost: Math.round(regionCost),
      daily: Math.round(dailyAvg2),
      days,
      accommodation: Math.round(accommodation),
      food: Math.round(food),
      transport: Math.round(transport),
      activities: Math.round(activities),
      visa: Math.round(visa),
    };
  }).filter(Boolean) as Array<{
    name: string; id: string; flag: string; country: string;
    cost: number; daily: number; days: number;
    accommodation: number; food: number; transport: number; activities: number; visa: number;
  }>;

  // Daily spend over trip timeline + cumulative.
  // Uses the same per-day formula as the scoring engine (dorm + food + activities)
  // so the cumulative total matches aux.total_estimated_cost_usd (minus inter-region
  // transport + visa which are not per-day costs).
  const dailySpend: Array<{ day: number; cost: number; cumulative: number }> = [];
  let day = 1;
  let cum = 0;
  for (const v of visits) {
    const region = data.regions[v.region_id];
    const cost = data.costs[v.region_id];
    if (!region || !cost) continue;
    const dorm = (cost.dorm_usd[0] + cost.dorm_usd[1]) / 2;
    const food = (cost.food_usd[0] + cost.food_usd[1]) / 2;
    const act = (cost.activities_usd[0] + cost.activities_usd[1]) / 2;
    const dailyAvg2 = dorm + food + act;
    for (let d = 0; d < v.duration_days; d++) {
      const c = Math.round(dailyAvg2);
      cum += c;
      dailySpend.push({ day, cost: c, cumulative: cum });
      day++;
    }
    if (v.gap_days_before > 0) {
      for (let d = 0; d < v.gap_days_before; d++) {
        const c = Math.round(dailyAvg2 * 0.3);
        cum += c;
        dailySpend.push({ day, cost: c, cumulative: cum });
        day++;
      }
    }
  }

  // Cost per country
  const costByCountry = (() => {
    const map: Record<string, number> = {};
    for (const r of regionCostData) {
      map[r.country] = (map[r.country] || 0) + r.cost;
    }
    return Object.entries(map).map(([code, cost]) => ({
      code, name: countryName(code), flag: countryFlag(code), cost: Math.round(cost),
      color: countryColor(code),
    })).sort((a, b) => b.cost - a.cost);
  })();

  // Cost per Day trend — least-squares slope on dailySpend
  const dayTrend = (() => {
    const n = dailySpend.length;
    if (n < 2) return { slope: 0, direction: "flat" as const, pct: 0 };
    const sumX = dailySpend.reduce((s, d) => s + d.day, 0);
    const sumY = dailySpend.reduce((s, d) => s + d.cost, 0);
    const sumXY = dailySpend.reduce((s, d) => s + d.day * d.cost, 0);
    const sumX2 = dailySpend.reduce((s, d) => s + d.day * d.day, 0);
    const denom = n * sumX2 - sumX * sumX;
    if (denom === 0) return { slope: 0, direction: "flat" as const, pct: 0 };
    const slope = (n * sumXY - sumX * sumY) / denom;
    const avgY = sumY / n;
    const pct = avgY > 0 ? (slope / avgY) * 100 : 0;
    const direction = pct > 1 ? "up" as const : pct < -1 ? "down" as const : "flat" as const;
    return { slope, direction, pct };
  })();

  // Budget health classification
  const health = (() => {
    if (total > budget * 1.05) return { status: "over", color: "#dc2626", label: "Over Budget", bg: "bg-rose-50 dark:bg-rose-950/30", text: "text-rose-700 dark:text-rose-300" };
    if (total > budget * 0.9) return { status: "close", color: "#f59e0b", label: "Close to Budget", bg: "bg-amber-50 dark:bg-amber-950/30", text: "text-amber-700 dark:text-amber-300" };
    return { status: "under", color: "#10b981", label: "Under Budget", bg: "bg-emerald-50 dark:bg-emerald-950/30", text: "text-emerald-700 dark:text-emerald-300" };
  })();
  const remaining = budget - total;
  const spentPct = budget > 0 ? Math.min(100, (total / budget) * 100) : 100;
  const remainingPct = Math.max(0, 100 - spentPct);

  // Scenario: cut accommodation by scenario%
  const scenarioTotal = total - aux.accommodation_cost_usd * (scenario / 100);

  // Drilldown: per-region breakdown for selected category
  const drilldownData = categoryDrilldown ? regionCostData.map((r) => {
    const cost = data.costs[r.id];
    if (!cost) return { ...r, value: 0 };
    let value = 0;
    if (categoryDrilldown === "accommodation") value = ((cost.dorm_usd[0] + cost.dorm_usd[1]) / 2) * r.days;
    else if (categoryDrilldown === "food") value = ((cost.food_usd[0] + cost.food_usd[1]) / 2) * r.days;
    else if (categoryDrilldown === "transport") value = ((cost.local_transport_usd[0] + cost.local_transport_usd[1]) / 2) * r.days;
    else if (categoryDrilldown === "activities") value = ((cost.activities_usd[0] + cost.activities_usd[1]) / 2) * r.days;
    else if (categoryDrilldown === "visa") value = r.visa;
    return { ...r, value: Math.round(value) };
  }).sort((a, b) => b.value - a.value) : [];

  // Donut data: spent vs remaining
  const donutData = [
    { name: "Spent", value: Math.round(total), color: health.color },
    { name: "Remaining", value: Math.max(0, Math.round(remaining)), color: "var(--surface-3)" },
  ];

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Header */}
        <div>
          <h2 className="font-heading text-xl font-bold brand-text">💰 Budget Plan</h2>
          <p className="text-xs text-text-tertiary">
            {visits.length} stops · {totalDays} days · daily avg {formatCost(dailyAvg)}
          </p>
        </div>

        {/* Budget Health card — full width */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden">
          <div className="px-4 py-3 brand-gradient text-white">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider">Budget Health</h3>
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide",
                  health.status === "over" && "bg-rose-100 text-rose-800",
                  health.status === "close" && "bg-amber-100 text-amber-800",
                  health.status === "under" && "bg-emerald-100 text-emerald-800",
                )}
              >
                {health.label}
              </span>
            </div>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-center">
            {/* Stats column */}
            <div className="space-y-1.5">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-bold">Total Budget</div>
                <div className="text-2xl font-bold font-heading text-text-primary">{formatCost(budget)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-bold">Estimated Cost</div>
                <div className="text-xl font-bold text-text-primary">{formatCost(total)}</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-bold">
                  {remaining >= 0 ? "Remaining" : "Over Budget"}
                </div>
                <div className={cn("text-2xl font-bold font-heading", remaining >= 0 ? "text-emerald-600" : "text-rose-600")}>
                  {remaining >= 0 ? formatCost(remaining) : `−${formatCost(-remaining)}`}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-bold">Daily Average</div>
                <div className="text-base font-semibold text-text-secondary">{formatCost(dailyAvg)}/day</div>
              </div>
            </div>

            {/* Budget bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] text-text-tertiary font-bold uppercase tracking-wider">
                <span>Budget Usage</span>
                <span>{spentPct.toFixed(0)}%</span>
              </div>
              <div className="h-4 bg-surface-2 rounded-full overflow-hidden border border-surface-3">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, spentPct)}%`,
                    background: `linear-gradient(90deg, ${health.color} 0%, ${health.color} 100%)`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-text-tertiary">
                <span>0</span>
                <span>{formatCost(budget)}</span>
              </div>
              <div className="text-[10px] text-text-tertiary">
                Projected total: <span className="font-semibold text-text-secondary">{formatCost(total)}</span>
              </div>
            </div>

            {/* Donut chart */}
            <div className="flex items-center justify-center">
              <div className="relative w-[120px] h-[120px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={38}
                      outerRadius={55}
                      paddingAngle={2}
                      startAngle={90}
                      endAngle={-270}
                    >
                      {donutData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v: number) => formatCost(v)}
                      contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8, fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <div className="text-[9px] uppercase tracking-wider text-text-tertiary font-bold">Used</div>
                  <div className="text-base font-bold text-text-primary">{spentPct.toFixed(0)}%</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Two-column row: Cost Breakdown pie + Cumulative spending */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Cost Breakdown donut + legend */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">🎨 Cost Breakdown</h3>
            <div className="flex items-center gap-4">
              <div className="w-[140px] h-[140px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={38} outerRadius={60} paddingAngle={2}>
                      {categoryData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatCost(v)} contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8, fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 flex-1 min-w-0">
                {categoryData.map((c) => (
                  <button
                    key={c.key}
                    onClick={() => setCategoryDrilldown(categoryDrilldown === c.key ? null : c.key)}
                    className={cn(
                      "flex items-center gap-2 text-xs w-full hover:bg-surface-1 rounded px-2 py-1 transition-colors",
                      categoryDrilldown === c.key && "bg-surface-2",
                    )}
                  >
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="text-text-secondary truncate">{c.emoji} {c.name}</span>
                    <span className="font-mono text-text-primary ml-auto">{formatCost(c.value)}</span>
                    <span className="text-text-tertiary w-10 text-right">{total > 0 ? Math.round(c.value / total * 100) : 0}%</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Cumulative spending line chart */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">📈 Cumulative Spending</h3>
            <div className="h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailySpend} margin={{ left: -10, right: 10, top: 4, bottom: 4 }}>
                  <defs>
                    <linearGradient id="cumGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--brand-primary)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="var(--brand-secondary)" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} tickFormatter={(v) => `D${v}`} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    formatter={(v: number) => formatCost(v)}
                    labelFormatter={(l) => `Day ${l}`}
                    contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8, fontSize: 12 }}
                  />
                  <Line type="monotone" dataKey="cumulative" stroke="var(--brand-primary)" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Stacked bar: cost breakdown per region */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3">📊 Cost Breakdown by Region</h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={regionCostData} margin={{ left: -10, right: 10, top: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                <XAxis dataKey="flag" tick={{ fontSize: 14 }} interval={0} />
                <YAxis tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} tickFormatter={(v) => `$${v}`} />
                <Tooltip
                  formatter={(v: number, n: string) => [formatCost(v), n]}
                  labelFormatter={(l) => regionCostData[Number(l)]?.name ?? ""}
                  contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="accommodation" name="Accommodation" stackId="a" fill="#0891b2" />
                <Bar dataKey="food" name="Food" stackId="a" fill="#f59e0b" />
                <Bar dataKey="transport" name="Local transit" stackId="a" fill="#10b981" />
                <Bar dataKey="activities" name="Activities" stackId="a" fill="#8b5cf6" />
                <Bar dataKey="visa" name="Visa" stackId="a" fill="#ec4899" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Two-column row: Per-region bar (kept) + Cost per Country */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Per-region total cost bar (kept) */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">💵 Total Cost by Region</h3>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionCostData} margin={{ left: -10, right: 10, top: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                  <XAxis dataKey="flag" tick={{ fontSize: 14 }} interval={0} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    formatter={(v: number) => formatCost(v)}
                    labelFormatter={(l) => regionCostData[Number(l)]?.name}
                    contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="cost" radius={[4, 4, 0, 0]}>
                    {regionCostData.map((r, i) => (
                      <Cell key={i} fill={countryColor(r.country)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Cost per Country */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">🌏 Cost per Country</h3>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={costByCountry} layout="vertical" margin={{ left: 30, right: 10, top: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} tickFormatter={(v) => `$${v}`} />
                  <YAxis type="category" dataKey="flag" tick={{ fontSize: 14 }} interval={0} width={28} />
                  <Tooltip
                    formatter={(v: number) => formatCost(v)}
                    labelFormatter={(l) => costByCountry[Number(l)]?.name ?? ""}
                    contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="cost" radius={[0, 4, 4, 0]}>
                    {costByCountry.map((c, i) => (
                      <Cell key={i} fill={c.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Two-column row: Daily spend line (kept) + Cost per Day trend */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Daily spend line chart (kept) */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">📅 Daily Spend Over Trip</h3>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailySpend} margin={{ left: -10, right: 10, top: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} tickFormatter={(v) => `D${v}`} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} tickFormatter={(v) => `$${v}`} />
                  <Tooltip formatter={(v: number) => `$${v}/day`} contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8, fontSize: 12 }} />
                  <Line type="stepAfter" dataKey="cost" stroke="#ea580c" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Cost per Day trend */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">📊 Cost per Day Trend</h3>
            <div className="flex items-center gap-4 mb-3">
              <div
                className={cn(
                  "flex items-center justify-center w-14 h-14 rounded-full text-2xl",
                  dayTrend.direction === "up" && "bg-rose-50 dark:bg-rose-950/30",
                  dayTrend.direction === "down" && "bg-emerald-50 dark:bg-emerald-950/30",
                  dayTrend.direction === "flat" && "bg-surface-2",
                )}
              >
                {dayTrend.direction === "up" ? "📈" : dayTrend.direction === "down" ? "📉" : "➡️"}
              </div>
              <div className="flex-1">
                <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-bold">Trend</div>
                <div
                  className={cn(
                    "text-lg font-bold",
                    dayTrend.direction === "up" && "text-rose-600",
                    dayTrend.direction === "down" && "text-emerald-600",
                    dayTrend.direction === "flat" && "text-text-secondary",
                  )}
                >
                  {dayTrend.direction === "up" ? "Increasing" : dayTrend.direction === "down" ? "Decreasing" : "Stable"}
                </div>
                <div className="text-[11px] text-text-tertiary">
                  {dayTrend.pct > 0 ? "+" : ""}{dayTrend.pct.toFixed(1)}% per day
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-lg bg-surface-1">
                <div className="text-[9px] uppercase tracking-wider text-text-tertiary font-bold">First Half</div>
                <div className="text-sm font-mono font-semibold text-text-primary">
                  {formatCost(dailySpend.slice(0, Math.floor(dailySpend.length / 2)).reduce((s, d) => s + d.cost, 0) / Math.max(1, Math.floor(dailySpend.length / 2)))}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-1">
                <div className="text-[9px] uppercase tracking-wider text-text-tertiary font-bold">Second Half</div>
                <div className="text-sm font-mono font-semibold text-text-primary">
                  {formatCost(dailySpend.slice(Math.floor(dailySpend.length / 2)).reduce((s, d) => s + d.cost, 0) / Math.max(1, dailySpend.length - Math.floor(dailySpend.length / 2)))}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-1">
                <div className="text-[9px] uppercase tracking-wider text-text-tertiary font-bold">Overall</div>
                <div className="text-sm font-mono font-semibold text-text-primary">{formatCost(dailyAvg)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Category drilldown (kept) */}
        {categoryDrilldown && (
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">
              {categoryData.find((c) => c.key === categoryDrilldown)?.emoji} {categoryData.find((c) => c.key === categoryDrilldown)?.name} by Region
            </h3>
            <div className="space-y-1">
              {drilldownData.map((r, i) => (
                <div key={`${r.id}-${i}`} className="flex items-center gap-2 text-xs">
                  <span>{r.flag}</span>
                  <span className="text-text-secondary w-32 truncate">{r.name}</span>
                  <div className="flex-1 h-4 bg-surface-2 rounded overflow-hidden">
                    <div
                      className="h-full rounded"
                      style={{
                        width: `${(r.value / Math.max(1, ...drilldownData.map((d) => d.value))) * 100}%`,
                        backgroundColor: categoryData.find((c) => c.key === categoryDrilldown)?.color,
                      }}
                    />
                  </div>
                  <span className="font-mono text-text-primary w-16 text-right">{formatCost(r.value)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Budget scenario (kept) */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3">📊 Budget Scenario</h3>
          <div className="flex items-center gap-4">
            <label className="text-xs text-text-tertiary whitespace-nowrap">Cut accommodation by:</label>
            <input type="range" min={0} max={50} value={scenario} onChange={(e) => setScenario(Number(e.target.value))} className="flex-1 accent-rose-500" />
            <span className="font-mono font-semibold text-text-primary w-10 text-right">{scenario}%</span>
          </div>
          <div className="mt-3 flex items-center justify-between p-3 rounded-lg bg-surface-1">
            <span className="text-xs text-text-tertiary">New total:</span>
            <span className="font-mono font-bold text-text-primary">{formatCost(scenarioTotal)}</span>
            <span className="text-xs font-semibold text-emerald-600">Save {formatCost(total - scenarioTotal)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
