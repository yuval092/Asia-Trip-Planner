"use client";

import { useItineraryStore } from "@/stores/itineraryStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { countryFlag, weatherCategoryColor } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import { parseISO } from "@/lib/utils/date";
import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EXAMPLES } from "@/lib/data/examples";
import { v4 as uuidv4 } from "uuid";
import { toast } from "sonner";
import type { RegionVisit, WeatherRecord, TravelRegion } from "@/types";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
} from "recharts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Country color palette — mirrors MapView so per-region chart lines match the map pins.
const COUNTRY_COLORS: Record<string, string> = {
  TH: "#e11d48", VN: "#059669", IN: "#ea580c", NP: "#92400e", PH: "#0891b2",
  JP: "#db2777", ID: "#7c3aed", MN: "#0d9488", CN: "#b45309", TW: "#be185d", LK: "#15803d",
  LA: "#4d7c0f", KH: "#b91c1c",
  GE: "#166534", KG: "#a16207",
};
function countryColor(code: string): string {
  return COUNTRY_COLORS[code] || "#64748b";
}

/** Background color for a temperature cell. Cold (blue) → hot (red) gradient. */
function tempBg(temp: number): string {
  // 0°C → hue 220 (blue), 40°C → hue 0 (red). 26°C ≈ neutral (yellow-green).
  const t = Math.max(0, Math.min(40, temp));
  const hue = (1 - t / 40) * 220;
  return `hsl(${hue.toFixed(0)}, 75%, 88%)`;
}

/** Background color for a rainfall cell. White (dry) → deep blue (wet). */
function rainfallBg(rain: number): string {
  // 0mm → transparent; 400mm+ → deep blue at 70% opacity.
  const r = Math.max(0, Math.min(400, rain));
  const alpha = (r / 400) * 0.7;
  return `rgba(30, 64, 175, ${alpha.toFixed(2)})`;
}

/** Text color for a rainfall cell — white text on heavy rain, dark on light.
 *  NOTE: the rainfall background is always a light→deep-blue rgba overlay on
 *  top of the cell, so for light rain the cell is effectively light-coloured
 *  in BOTH themes. Using `text-text-primary` here would render white-on-light
 *  in dark mode (unreadable), so we pin to slate-900 for the light-rain case. */
function rainfallText(rain: number): string {
  return rain > 220 ? "text-white" : "text-slate-900";
}

export function WeatherView() {
  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const loadItinerary = useItineraryStore((s) => s.loadItinerary);
  const [showAll, setShowAll] = useState(false);

  const data = getEffectiveDataBundle();

  // Build a fast lookup: weatherByRegion[regionId][month][half] = WeatherRecord
  const weatherByRegion = useMemo(() => {
    const map: Record<string, Record<number, Record<1 | 2, WeatherRecord>>> = {};
    for (const w of data.weather) {
      if (!map[w.region_id]) map[w.region_id] = {};
      if (!map[w.region_id][w.month]) map[w.region_id][w.month] = {} as Record<1 | 2, WeatherRecord>;
      map[w.region_id][w.month][w.half] = w;
    }
    return map;
  }, [data]);

  // Visited regions in visit order (deduped)
  const visitedRegions = useMemo<TravelRegion[]>(() => {
    const seen = new Set<string>();
    const out: TravelRegion[] = [];
    for (const v of visits) {
      if (seen.has(v.region_id)) continue;
      seen.add(v.region_id);
      const r = data.regions[v.region_id];
      if (r) out.push(r);
    }
    return out;
  }, [visits, data]);

  // Shown regions: visited by default; toggle to all
  const shownRegions = useMemo(() => {
    if (showAll) return REGION_LIST;
    return visitedRegions;
  }, [showAll, visitedRegions]);

  // Get visit month for highlighting (region-level — first time region is visited)
  function getVisitMonth(regionId: string): number | null {
    const visit = visits.find((v) => v.region_id === regionId);
    if (!visit) return null;
    const start = parseISO(visit.start_date || tripStartDate);
    return start.getMonth() + 1;
  }

  // Average weather score per month per region (mean of h1+h2)
  function avgScore(regionId: string, month: number): number | null {
    const months = weatherByRegion[regionId]?.[month];
    if (!months) return null;
    const h1 = months[1]?.weather_score;
    const h2 = months[2]?.weather_score;
    if (h1 == null && h2 == null) return null;
    const vals = [h1, h2].filter((v): v is number => v != null);
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  // Best months summary — top 3 months per visited region by avg score
  const bestMonths = useMemo(() => {
    return visitedRegions.map((region) => {
      const months: Array<{ month: number; score: number }> = [];
      for (let m = 1; m <= 12; m++) {
        const s = avgScore(region.region_id, m);
        if (s != null) months.push({ month: m, score: s });
      }
      months.sort((a, b) => b.score - a.score);
      return { region, top: months.slice(0, 3) };
    });
  }, [visitedRegions, weatherByRegion]);

  // Line chart data: 12 months × N regions (each region = a line)
  const lineChartData = useMemo(() => {
    return MONTHS.map((m, i) => {
      const month = i + 1;
      const row: Record<string, number | string> = { month: m };
      for (const region of visitedRegions) {
        const s = avgScore(region.region_id, month);
        if (s != null) row[region.region_id] = Math.round(s * 100);
      }
      return row;
    });
  }, [visitedRegions, weatherByRegion]);

  // Radar chart data: avg weather score per visited region
  const radarData = useMemo(() => {
    return visitedRegions.map((region) => {
      const scores: number[] = [];
      for (let m = 1; m <= 12; m++) {
        const s = avgScore(region.region_id, m);
        if (s != null) scores.push(s);
      }
      const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      return { region: region.region_id, score: Math.round(avg * 100) };
    });
  }, [visitedRegions, weatherByRegion]);

  function loadExample() {
    // Pick a curated multi-region example for a good weather demo.
    const pick = EXAMPLES.find((e) => e.id === "thailand-loop") ?? EXAMPLES[0];
    const exampleVisits: RegionVisit[] = pick.visits.map((v) => ({
      visit_id: uuidv4(),
      region_id: v.region_id,
      start_date: "",
      end_date: "",
      duration_days: v.duration_days,
      gap_days_before: v.gap_days_before,
      is_transit: false,
      is_manual_override: false,
    }));
    loadItinerary(exampleVisits, pick.startDate);
    toast.success(`Loaded "${pick.name}"`, { description: `${pick.visits.length} stops · ${pick.style}` });
  }

  // ── Empty state ─────────────────────────────────────────────────────────
  if (visits.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="text-center max-w-md">
          <div className="text-5xl mb-4">🌤️</div>
          <h2 className="font-heading text-2xl font-bold text-text-primary mb-2">No weather data yet</h2>
          <p className="text-text-secondary mb-5">
            Add regions to your itinerary to see weather scores, temperature and rainfall charts for the
            places you&apos;ll actually visit.
          </p>
          <Button onClick={loadExample} className="brand-gradient text-white">
            Load an example
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold brand-text">🌤️ Weather Plan</h2>
            <p className="text-xs text-text-tertiary">
              Showing <span className="font-semibold text-text-secondary">{shownRegions.length}</span> region
              {shownRegions.length !== 1 ? "s" : ""} · visit month highlighted with a ring
            </p>
          </div>
          <div className="flex items-center gap-1 bg-surface-2 rounded-lg p-1">
            <button
              onClick={() => setShowAll(false)}
              className={cn(
                "px-3 py-1 text-xs font-semibold rounded-md transition-colors",
                !showAll ? "bg-surface-0 text-text-primary shadow-sm" : "text-text-tertiary hover:text-text-secondary",
              )}
            >
              Visited ({visitedRegions.length})
            </button>
            <button
              onClick={() => setShowAll(true)}
              className={cn(
                "px-3 py-1 text-xs font-semibold rounded-md transition-colors",
                showAll ? "bg-surface-0 text-text-primary shadow-sm" : "text-text-tertiary hover:text-text-secondary",
              )}
            >
              All {REGION_LIST.length}
            </button>
          </div>
        </div>

        {/* Best months summary */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3">🌞 Best Months per Region</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {bestMonths.map(({ region, top }) => (
              <div key={region.region_id} className="flex items-center gap-2 p-2 rounded-lg bg-surface-1">
                <span className="text-base">{countryFlag(region.country_code)}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-text-primary truncate">{region.region_name}</div>
                  <div className="text-[10px] text-text-tertiary font-mono">{region.region_id}</div>
                </div>
                <div className="flex gap-1">
                  {top.map(({ month, score }) => {
                    const cat = score >= 0.85 ? "EXCELLENT" : score >= 0.7 ? "GOOD" : score >= 0.5 ? "REASONABLE" : "NOT_RECOMMENDED";
                    return (
                      <div
                        key={month}
                        className={cn("px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border", weatherCategoryColor(cat))}
                        title={`${MONTHS[month - 1]}: ${Math.round(score * 100)}/100`}
                      >
                        {MONTHS[month - 1]}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Line chart: weather scores by month */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">📈 Weather Scores by Month</h3>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={lineChartData} margin={{ left: -16, right: 8, top: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} tickFormatter={(v) => `${v}`} />
                  <Tooltip
                    formatter={(v: number) => `${v}/100`}
                    contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8, fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  {visitedRegions.map((region) => (
                    <Line
                      key={region.region_id}
                      type="monotone"
                      dataKey={region.region_id}
                      stroke={countryColor(region.country_code)}
                      strokeWidth={2}
                      dot={{ r: 2 }}
                      activeDot={{ r: 5 }}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Radar chart: avg weather score per region */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">🎯 Average Weather Score per Region</h3>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} outerRadius="75%">
                  <PolarGrid stroke="var(--surface-3)" />
                  <PolarAngleAxis dataKey="region" tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "var(--text-muted)" }} angle={90} />
                  <Radar
                    name="Avg Score"
                    dataKey="score"
                    stroke="var(--brand-primary)"
                    fill="var(--brand-primary)"
                    fillOpacity={0.35}
                  />
                  <Tooltip
                    formatter={(v: number) => `${v}/100`}
                    contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8, fontSize: 12 }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Tabbed tables */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden">
          <Tabs defaultValue="scores" className="w-full">
            <div className="border-b border-surface-3 px-3 pt-3">
              <TabsList className="bg-surface-2">
                <TabsTrigger value="scores" className="text-xs">Weather Scores</TabsTrigger>
                <TabsTrigger value="temp" className="text-xs">Temperature (°C)</TabsTrigger>
                <TabsTrigger value="rain" className="text-xs">Rainfall (mm)</TabsTrigger>
              </TabsList>
            </div>

            {/* Tab 1: Weather scores (12×2 grid) */}
            <TabsContent value="scores" className="p-0 mt-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <caption className="sr-only">Weather scores by region and month (half-monthly)</caption>
                  <thead>
                    <tr className="border-b border-surface-3 bg-surface-1">
                      <th scope="col" className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-tertiary sticky left-0 bg-surface-1 z-10 min-w-[170px]">Region</th>
                      {MONTHS.map((m) => (
                        <th key={m} scope="col" className="px-1 py-2.5 text-center text-[10px] font-bold text-text-tertiary min-w-[38px]">{m.slice(0, 1)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shownRegions.map((region) => {
                      const visitMonth = getVisitMonth(region.region_id);
                      return (
                        <tr key={region.region_id} className="border-b border-surface-3 hover:bg-surface-1">
                          <th scope="row" className="px-3 py-2 sticky left-0 bg-surface-0 z-10 text-left font-normal">
                            <div className="flex items-center gap-1.5">
                              <span>{countryFlag(region.country_code)}</span>
                              <div>
                                <div className="font-medium text-text-primary">{region.region_name}</div>
                                <div className="text-[9px] text-text-tertiary font-mono">{region.region_id}</div>
                              </div>
                            </div>
                          </th>
                          {MONTHS.map((_, mIdx) => {
                            const month = mIdx + 1;
                            const h1 = weatherByRegion[region.region_id]?.[month]?.[1];
                            const h2 = weatherByRegion[region.region_id]?.[month]?.[2];
                            const isVisit = visitMonth === month;
                            return (
                              <td key={month} className={cn("px-1 py-1 text-center", isVisit && "ring-2 ring-brand-primary ring-inset")}>
                                <div className="flex flex-col gap-0.5">
                                  {[h1, h2].map((w, i) => (
                                    w ? (
                                      <div key={i} className={cn("text-[9px] font-mono font-semibold rounded px-0.5 py-0.5 border", weatherCategoryColor(w.weather_category))}>
                                        {Math.round(w.weather_score * 100)}
                                      </div>
                                    ) : <div key={i} className="text-[9px] text-text-muted">—</div>
                                  ))}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            {/* Tab 2: Temperature (12-month, blue→red gradient) */}
            <TabsContent value="temp" className="p-0 mt-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <caption className="sr-only">Monthly average temperature (°C) by region</caption>
                  <thead>
                    <tr className="border-b border-surface-3 bg-surface-1">
                      <th scope="col" className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-tertiary sticky left-0 bg-surface-1 z-10 min-w-[170px]">Region</th>
                      {MONTHS.map((m) => (
                        <th key={m} scope="col" className="px-1 py-2.5 text-center text-[10px] font-bold text-text-tertiary min-w-[44px]">{m.slice(0, 1)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shownRegions.map((region) => {
                      const visitMonth = getVisitMonth(region.region_id);
                      return (
                        <tr key={region.region_id} className="border-b border-surface-3 hover:bg-surface-1">
                          <th scope="row" className="px-3 py-2 sticky left-0 bg-surface-0 z-10 text-left font-normal">
                            <div className="flex items-center gap-1.5">
                              <span>{countryFlag(region.country_code)}</span>
                              <div>
                                <div className="font-medium text-text-primary">{region.region_name}</div>
                                <div className="text-[9px] text-text-tertiary font-mono">{region.region_id}</div>
                              </div>
                            </div>
                          </th>
                          {MONTHS.map((_, mIdx) => {
                            const month = mIdx + 1;
                            const h1 = weatherByRegion[region.region_id]?.[month]?.[1];
                            const h2 = weatherByRegion[region.region_id]?.[month]?.[2];
                            const isVisit = visitMonth === month;
                            const temps = [h1?.temp_avg_c, h2?.temp_avg_c].filter((v): v is number => v != null);
                            const avgT = temps.length > 0 ? temps.reduce((a, b) => a + b, 0) / temps.length : null;
                            return (
                              <td key={month} className={cn("px-1 py-1 text-center", isVisit && "ring-2 ring-brand-primary ring-inset")}>
                                {avgT != null ? (
                                  <div
                                    className="text-[10px] font-mono font-semibold rounded px-1 py-1 text-slate-900"
                                    style={{ backgroundColor: tempBg(avgT) }}
                                    title={`${MONTHS[month - 1]}: ${avgT.toFixed(1)}°C`}
                                  >
                                    {avgT.toFixed(0)}°
                                  </div>
                                ) : (
                                  <div className="text-[9px] text-text-muted">—</div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 text-[10px] text-text-tertiary border-t border-surface-3 bg-surface-1">
                <span>Scale:</span>
                <span className="inline-block w-6 h-3 rounded" style={{ backgroundColor: tempBg(0) }} /> 0°C
                <span className="inline-block w-6 h-3 rounded" style={{ backgroundColor: tempBg(15) }} /> 15°C
                <span className="inline-block w-6 h-3 rounded" style={{ backgroundColor: tempBg(26) }} /> 26°C
                <span className="inline-block w-6 h-3 rounded" style={{ backgroundColor: tempBg(35) }} /> 35°C
                <span className="inline-block w-6 h-3 rounded" style={{ backgroundColor: tempBg(40) }} /> 40°C
              </div>
            </TabsContent>

            {/* Tab 3: Rainfall (12-month, white→blue gradient) */}
            <TabsContent value="rain" className="p-0 mt-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <caption className="sr-only">Monthly rainfall (mm) by region</caption>
                  <thead>
                    <tr className="border-b border-surface-3 bg-surface-1">
                      <th scope="col" className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-tertiary sticky left-0 bg-surface-1 z-10 min-w-[170px]">Region</th>
                      {MONTHS.map((m) => (
                        <th key={m} scope="col" className="px-1 py-2.5 text-center text-[10px] font-bold text-text-tertiary min-w-[44px]">{m.slice(0, 1)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shownRegions.map((region) => {
                      const visitMonth = getVisitMonth(region.region_id);
                      return (
                        <tr key={region.region_id} className="border-b border-surface-3 hover:bg-surface-1">
                          <th scope="row" className="px-3 py-2 sticky left-0 bg-surface-0 z-10 text-left font-normal">
                            <div className="flex items-center gap-1.5">
                              <span>{countryFlag(region.country_code)}</span>
                              <div>
                                <div className="font-medium text-text-primary">{region.region_name}</div>
                                <div className="text-[9px] text-text-tertiary font-mono">{region.region_id}</div>
                              </div>
                            </div>
                          </th>
                          {MONTHS.map((_, mIdx) => {
                            const month = mIdx + 1;
                            const h1 = weatherByRegion[region.region_id]?.[month]?.[1];
                            const h2 = weatherByRegion[region.region_id]?.[month]?.[2];
                            const isVisit = visitMonth === month;
                            const rains = [h1?.rainfall_mm, h2?.rainfall_mm].filter((v): v is number => v != null);
                            const avgR = rains.length > 0 ? rains.reduce((a, b) => a + b, 0) / rains.length : null;
                            return (
                              <td key={month} className={cn("px-1 py-1 text-center", isVisit && "ring-2 ring-brand-primary ring-inset")}>
                                {avgR != null ? (
                                  <div
                                    className={cn("text-[10px] font-mono font-semibold rounded px-1 py-1", rainfallText(avgR))}
                                    style={{ backgroundColor: rainfallBg(avgR) }}
                                    title={`${MONTHS[month - 1]}: ${avgR.toFixed(0)} mm`}
                                  >
                                    {Math.round(avgR)}
                                  </div>
                                ) : (
                                  <div className="text-[9px] text-text-muted">—</div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 text-[10px] text-text-tertiary border-t border-surface-3 bg-surface-1">
                <span>Scale:</span>
                <span className="inline-block w-6 h-3 rounded border border-surface-3" style={{ backgroundColor: rainfallBg(0) }} /> 0 mm
                <span className="inline-block w-6 h-3 rounded" style={{ backgroundColor: rainfallBg(100) }} /> 100 mm
                <span className="inline-block w-6 h-3 rounded" style={{ backgroundColor: rainfallBg(200) }} /> 200 mm
                <span className="inline-block w-6 h-3 rounded" style={{ backgroundColor: rainfallBg(300) }} /> 300 mm
                <span className="inline-block w-6 h-3 rounded" style={{ backgroundColor: rainfallBg(400) }} /> 400+ mm
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-text-tertiary">
          <span>Legend:</span>
          {["EXCELLENT", "GOOD", "REASONABLE", "NOT_RECOMMENDED"].map((c) => (
            <span key={c} className={cn("px-2 py-0.5 rounded text-[10px] font-semibold border", weatherCategoryColor(c))}>
              {c.replace(/_/g, " ")}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 bg-transparent border-2 border-brand-primary rounded-sm" /> Visit month
          </span>
        </div>
      </div>
    </div>
  );
}
