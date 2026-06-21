"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useUIStore } from "@/stores/uiStore";
import { useItineraryStore } from "@/stores/itineraryStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { countryName, formatCost, weatherCategoryColor } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft, Plus, Eye, EyeOff, MapPin, Star, Route as RouteIcon,
  Gauge, CalendarDays, Mountain, Users, Wallet,
  Sparkles, CloudRain, Activity as ActivityIcon, Globe2, Flag,
  HeartPulse, ShieldAlert, Syringe, ImageIcon, X, ChevronLeft, ChevronRight,
} from "lucide-react";
import {
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, Radar,
  LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell,
  ReferenceArea,
} from "recharts";
import { ACTIVITY_KEYS } from "@/types";
import type { TravelRegion } from "@/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { getRegionImages } from "@/lib/data/regionImages";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** task5-subtabs — Sub-tab definitions for the RegionDetailView.
 *  Each entry maps one of the long page's sections to a label + icon used in
 *  both the desktop sub-sidebar and the mobile horizontal scrollable tab bar.
 *  Only the active tab's content is rendered, which keeps the DOM light and
 *  avoids mounting heavy recharts charts for sections the user isn't viewing. */
const SUB_TABS = [
  { key: "overview", label: "Overview", icon: MapPin },
  { key: "images", label: "Images", icon: ImageIcon },
  { key: "weather", label: "Weather", icon: CloudRain },
  { key: "activities", label: "Activities", icon: ActivityIcon },
  { key: "costs", label: "Costs", icon: Wallet },
  { key: "social", label: "Social", icon: Users },
  { key: "health", label: "Health", icon: HeartPulse },
  { key: "festivals", label: "Festivals", icon: Star },
  { key: "transport", label: "Transport", icon: RouteIcon },
  { key: "visa", label: "Visa", icon: Globe2 },
] as const;

type SubTabKey = (typeof SUB_TABS)[number]["key"];

/** Returns a fill color (hex) for a 0–100 travel suitability score. */
function suitabilityColor(score: number): string {
  if (score >= 75) return "#10b981"; // green
  if (score >= 50) return "#f59e0b"; // amber
  return "#ef4444"; // red
}

/** task9-health: Returns a fill color for a 0.0–1.0 health_score (1.0 = very safe, 0.0 = very risky).
 *  Thresholds per task spec: green ≥0.7, amber 0.4–0.7, red <0.4. */
function healthScoreColor(score: number): string {
  if (score >= 0.7) return "#10b981"; // green — safe
  if (score >= 0.4) return "#f59e0b"; // amber — moderate
  return "#ef4444"; // red — risky
}

/** task9-health: Returns a short qualitative label for a health_score. */
function healthScoreLabel(score: number): string {
  if (score >= 0.85) return "Very safe";
  if (score >= 0.7) return "Safe";
  if (score >= 0.4) return "Moderate risk";
  return "High risk";
}

/** Returns a fill color for a rainfall value (mm) — light→dark blue by intensity. */
function rainfallColor(mm: number, max: number): string {
  if (max <= 0) return "#7dd3fc";
  const t = Math.min(1, mm / max);
  // interpolate light blue (#bae6fd) → dark blue (#1e3a8a)
  const r = Math.round(0xba + (0x1e - 0xba) * t);
  const g = Math.round(0xe6 + (0x3a - 0xe6) * t);
  const b = Math.round(0xfd + (0x8a - 0xfd) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

export function RegionDetailView() {
  const selectedRegionId = useUIStore((s) => s.selectedRegionId);
  const setView = useUIStore((s) => s.setView);
  const openRegionPanel = useUIStore((s) => s.openRegionPanel);
  const addVisit = useItineraryStore((s) => s.addVisit);
  const visits = useItineraryStore((s) => s.visits);
  const toggleRegionHidden = useUIStore((s) => s.toggleRegionHidden);
  const hiddenRegions = useUIStore((s) => s.hiddenRegions);

  // task5-subtabs — local UI state for the active sub-tab. Hook is called
  // unconditionally (before the early return) so React's rules of hooks hold.
  const [activeTab, setActiveTab] = useState<SubTabKey>("overview");

  const data = getEffectiveDataBundle();
  const region = selectedRegionId ? data.regions[selectedRegionId] : null;

  if (!region) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-4">🗺️</div>
          <p className="text-text-secondary mb-4">Select a region to view details.</p>
          <Button onClick={() => setView("map")} className="brand-gradient text-white border-0">Open Map</Button>
        </div>
      </div>
    );
  }

  const weather = data.weather.filter((w) => w.region_id === region.region_id);
  const social = data.social[region.region_id];
  const activity = data.activity[region.region_id];
  const cost = data.costs[region.region_id];

  // Festivals — regional (this region) and national (same country code as region_id)
  const regionalFestivals = data.festivals.filter((f) => f.region_id === region.region_id);
  const nationalFestivals = data.festivals.filter(
    (f) => f.region_id === region.country_code && f.region_id !== region.region_id,
  );
  const festivals = [...regionalFestivals, ...nationalFestivals]
    .map((f) => ({
      ...f,
      scope: f.region_id === region.region_id ? "Regional" : "National" as const,
    }))
    .sort((a, b) => a.month - b.month || (a.day_of_month ?? 0) - (b.day_of_month ?? 0));

  const visas = data.visas.filter((v) => v.country_code === region.country_code);

  // Transport — sorted cheapest → most expensive.
  // Defensive: exclude same-region (from === to) pairs — these are nonsensical
  // self-loops that previously slipped into transportCosts.ts and rendered as
  // "→ Region · $15 · 2h" rows in the UI. The data file is now clean, but the
  // guard keeps the UI safe if any are re-introduced via the data editor.
  const transportCosts = data.transportCosts
    .filter(
      (t) =>
        t.from_region !== t.to_region &&
        (t.from_region === region.region_id || t.to_region === region.region_id),
    )
    .slice()
    .sort((a, b) => a.cost_usd - b.cost_usd);

  const isHidden = hiddenRegions.has(region.region_id);
  const isVisited = visits.some((v) => v.region_id === region.region_id);
  const visitIndex = visits.findIndex((v) => v.region_id === region.region_id);
  

  // Build chart data — one entry per month, averaged across halves.
  const weatherChartData = MONTHS.map((m, i) => {
    const h1 = weather.find((w) => w.month === i + 1 && w.half === 1);
    const h2 = weather.find((w) => w.month === i + 1 && w.half === 2);
    const score = Math.round(((h1?.weather_score ?? 0) + (h2?.weather_score ?? 0)) / 2 * 100);
    return {
      month: m,
      monthIdx: i + 1,
      score,
      temp: Math.round(((h1?.temp_avg_c ?? 0) + (h2?.temp_avg_c ?? 0)) / 2),
      rainfall: Math.round(((h1?.rainfall_mm ?? 0) + (h2?.rainfall_mm ?? 0)) / 2),
      humidity: Math.round(((h1?.humidity_pct ?? 0) + (h2?.humidity_pct ?? 0)) / 2),
      category: h1?.weather_category ?? "REASONABLE",
    };
  });
  const maxRainfall = Math.max(1, ...weatherChartData.map((d) => d.rainfall));

  // Activity radar (kept for compact visual at the top of the activity section)
  const activityRadar = activity
    ? ACTIVITY_KEYS.map((k) => ({ subject: k, value: Math.round((activity[k] ?? 0) * 100) }))
    : [];

  const costData = cost ? [
    { name: "Dorm", min: cost.dorm_usd[0], max: cost.dorm_usd[1], color: "#0891b2" },
    { name: "Food", min: cost.food_usd[0], max: cost.food_usd[1], color: "#f59e0b" },
    { name: "Transport", min: cost.local_transport_usd[0], max: cost.local_transport_usd[1], color: "#10b981" },
    { name: "Activities", min: cost.activities_usd[0], max: cost.activities_usd[1], color: "#8b5cf6" },
  ] : [];

  // Elevation range = span between min and max (a real, meaningful number,
  // unlike the old "mid" which was a fabricated average of min+max that
  // misrepresented the terrain — e.g. min 100m + max 5000m → "mid" 2550m,
  // a value that doesn't correspond to any actual elevation in the region).
  const elevLow = region.min_elevation_m;
  const elevHigh = region.max_elevation_m;
  const elevRange = elevHigh - elevLow;

  // Top destinations (comma-separated) — show top 3
  const destinations = region.destinations ?? [];
  const topDestinations = destinations.slice(0, 3).join(", ") + (destinations.length > 3 ? ` +${destinations.length - 3}` : "");

  // Overview paragraph: prefer overview_description, fall back to attractions
  const overviewParagraph = region.overview_description ?? region.attractions;

  // Tooltip style for recharts
  const tooltipStyle = {
    background: "var(--surface-0)",
    border: "1px solid var(--surface-3)",
    borderRadius: 8,
  };

  return (
    <div className="h-full flex bg-app">
      {/* Left sub-sidebar — same pattern as SettingsView and AnalysisView.
          Vertical on all screen sizes (no mobile horizontal fallback). */}
      <aside className="w-56 shrink-0 border-r border-surface-3 bg-surface-0 p-2 overflow-y-auto hidden sm:block">
        <div className="px-2 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-text-muted">
          Region Details
        </div>
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              data-testid={`subtab-${tab.key}`}
              aria-label={tab.label}
              className={cn(
                "w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors mb-0.5",
                activeTab === tab.key
                  ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold"
                  : "text-text-secondary hover:bg-surface-2",
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Right content area — a single scroll container.
          The cover image lives in normal flow (scrolls away as you read
          down), immediately followed by a STICKY compact header that pins
          to the top and keeps the region name + actions visible at all
          times. This gives maximum vertical space to the active tab's
          content once the user scrolls past the hero. */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto">
          {/* Hero cover image — scrolls away */}
          <RegionCover region={region} isVisited={isVisited} isBeta={false} isHidden={isHidden} visitIndex={visitIndex} onBack={() => setView("map")} />

          {/* Sticky compact header — stays pinned under the cover.
              Contains the region identity (emoji + name + id · country) and
              the primary actions (Add / Hide / View on Map) so they remain
              reachable without scrolling back to the top. */}
          <div className="sticky top-0 z-20 bg-surface-0/95 backdrop-blur-sm border-b border-surface-3 shadow-sm">
            <div className="flex items-center gap-2 px-3 sm:px-5 py-2">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-text-secondary hover:text-text-primary shrink-0"
                onClick={() => setView("map")}
                aria-label="Back to map"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <span className="text-2xl leading-none shrink-0">{region.emoji || "📍"}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h1 className="font-heading text-base sm:text-lg font-bold text-text-primary truncate leading-tight">
                    {region.region_name}
                  </h1>
                  {isVisited && <Badge className="bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-0 text-[10px] shrink-0">Stop {visitIndex + 1}</Badge>}
                  {isHidden && <Badge className="bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-0 text-[10px] shrink-0">Hidden</Badge>}
                </div>
                <div className="text-xs text-text-tertiary font-mono truncate">
                  {region.region_id} · {countryName(region.country_code)}
                </div>
              </div>
              {/* Primary actions — compact, always visible */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  onClick={() => { addVisit(region.region_id); toast.success(`Added ${region.region_name}`); }}
                  className="brand-gradient text-white border-0 h-8"
                  disabled={isHidden}
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={() => { toggleRegionHidden(region.region_id); toast.success(isHidden ? "Region shown" : "Region hidden"); }}
                >
                  {isHidden ? <Eye className="w-3.5 h-3.5 mr-1" /> : <EyeOff className="w-3.5 h-3.5 mr-1" />}
                  <span className="hidden sm:inline">{isHidden ? "Show" : "Hide"}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={() => { openRegionPanel(region.region_id); setView("map"); }}
                >
                  <MapPin className="w-3.5 h-3.5 mr-1" />
                  <span className="hidden sm:inline">Map</span>
                </Button>
              </div>
            </div>
            {/* Mobile sub-tab selector (only on small screens) */}
            <div className="sm:hidden px-3 pb-2">
              <select
                value={activeTab}
                onChange={(e) => setActiveTab(e.target.value as typeof activeTab)}
                className="w-full p-2 border border-surface-3 rounded-lg bg-surface-0 text-text-primary text-sm font-medium"
              >
                {SUB_TABS.map((tab) => (
                  <option key={tab.key} value={tab.key}>{tab.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Active tab content */}
          <div className="px-4 sm:px-6 py-5 space-y-6">
            {activeTab === "overview" && (
            <>
              {/* ─── Overview cards (general facts) ───────────────────────── */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* Elevation card: low / high / range + profile category.
                    "Range" is the real span (high − low), not a fabricated average. */}
                <div className="bg-surface-0 rounded-xl border border-surface-3 p-3 shadow-sm">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Mountain className="w-4 h-4 text-violet-500" />
                    <div className="text-xs uppercase tracking-wider text-text-tertiary font-bold">Elevation</div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-text-muted font-medium">Low</span>
                      <span className="font-mono font-bold text-text-primary text-sm">{elevLow}m</span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-text-muted font-medium">High</span>
                      <span className="font-mono font-bold text-text-primary text-sm">{elevHigh}m</span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-text-muted font-medium">Range</span>
                      <span className="font-mono font-semibold text-violet-600 dark:text-violet-400 text-sm">{elevRange}m</span>
                    </div>
                  </div>
                  <div className="text-xs text-text-muted mt-1.5 capitalize font-medium">{region.elevation_profile.replace(/_/g, " ")}</div>
                </div>

                <StatCard emoji="💰" label="Daily Budget" value={`$${region.daily_budget_usd[0]}–$${region.daily_budget_usd[1]}`} sub="per day" />
                <StatCard emoji="📅" label="Best Months" value={region.peak_months.map((m) => MONTHS[m - 1]).join(", ")} sub="peak season" />

                {/* Destinations card */}
                <div className="bg-surface-0 rounded-xl border border-surface-3 p-3 shadow-sm">
                  <div className="flex items-center gap-1.5 mb-1">
                    <MapPin className="w-4 h-4 text-rose-500" />
                    <div className="text-xs uppercase tracking-wider text-text-tertiary font-bold">Destinations</div>
                  </div>
                  <div className="text-sm text-text-primary leading-snug font-medium">{topDestinations || "—"}</div>
                  <div className="text-xs text-text-muted mt-1 font-medium">{destinations.length} spot{destinations.length === 1 ? "" : "s"}</div>
                </div>
              </div>

              {/* ─── Overview Section ─────────────────────────────────────── */}
              <Section title="Overview" icon={<MapPin className="w-4 h-4" />}>
                <p className="text-[15px] text-text-secondary leading-relaxed">{overviewParagraph}</p>

                {/* Info grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
                  <InfoRow label="Climate Zone" value={region.climate_zone.replace(/_/g, " ")} />
                  <InfoRow label="Health Risk" value={`${Math.round(region.health_risk_score * 100)}/100`} />
                  <InfoRow label="Connectivity" value={`${Math.round(region.connectivity_score * 100)}/100`} />
                  {region.requires_acclimatization && <InfoRow label="Acclimatization" value="Required" valueClass="text-rose-600" />}
                </div>

                <Divider />

                {/* Popular Destinations subsection */}
                {destinations.length > 0 && (
                  <>
                    <SubHeading icon={<MapPin className="w-3.5 h-3.5" />}>Popular Destinations</SubHeading>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {destinations.map((d) => (
                        <Badge key={d} className="bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-0 text-[11px]">
                          <MapPin className="w-3 h-3 mr-1" /> {d}
                        </Badge>
                      ))}
                    </div>
                  </>
                )}

                <Divider />

                {/* Peak / shoulder / off months */}
                <SubHeading icon={<CalendarDays className="w-3.5 h-3.5" />}>Season Calendar</SubHeading>
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-text-tertiary w-20 font-semibold">Peak:</span>
                    <div className="flex flex-wrap gap-1">{region.peak_months.map((m) => <Badge key={m} className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs font-semibold">{MONTHS[m - 1]}</Badge>)}</div>
                  </div>
                  {region.shoulder_months.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-text-tertiary w-20 font-semibold">Shoulder:</span>
                      <div className="flex flex-wrap gap-1">{region.shoulder_months.map((m) => <Badge key={m} className="bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 text-xs font-semibold">{MONTHS[m - 1]}</Badge>)}</div>
                    </div>
                  )}
                  {region.off_months.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-text-tertiary w-20 font-semibold">Off:</span>
                      <div className="flex flex-wrap gap-1">{region.off_months.map((m) => <Badge key={m} className="bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-xs font-semibold">{MONTHS[m - 1]}</Badge>)}</div>
                    </div>
                  )}
                </div>
              </Section>
            </>
          )}

          {/* ─── Image Gallery (tasks5-11) — "Images" sub-tab ────────────── */}
          {activeTab === "images" && (
            <ImageGallery regionId={region.region_id} regionName={region.region_name} />
          )}

          {/* ─── Weather Section — 4 separate graphs ─────────────────────── */}
          {activeTab === "weather" && (
            weather.length > 0 ? (
              <Section title="Weather Year-Round" icon={<CloudRain className="w-4 h-4" />}>
                <div className="space-y-4">
                  {/* 1. Travel Suitability Score */}
                  <ChartCard title="Travel Suitability Score" subtitle="0–100, derived from weather_score × 100">
                    <div className="h-[180px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={weatherChartData} margin={{ left: -15, right: 10 }}>
                          {/* Peak season band (75–100) */}
                          <ReferenceArea y1={75} y2={100} fill="#10b981" fillOpacity={0.08} />
                          {/* Off season band (0–50) */}
                          <ReferenceArea y1={0} y2={50} fill="#ef4444" fillOpacity={0.08} />
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                          <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--text-tertiary)" }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} />
                          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v}/100`, "Suitability"]} />
                          <Bar dataKey="score" radius={[3, 3, 0, 0]}>
                            {weatherChartData.map((d, i) => (
                              <Cell key={i} fill={suitabilityColor(d.score)} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 text-[10px] text-text-muted">
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500" /> Peak (75+)</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-amber-500" /> Good (50–74)</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-500" /> Off (&lt;50)</span>
                    </div>
                  </ChartCard>

                  {/* 2. Average Temperature */}
                  <ChartCard title="Average Temperature" subtitle="°C, monthly average">
                    <div className="h-[160px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={weatherChartData} margin={{ left: -15, right: 10 }}>
                          <defs>
                            <linearGradient id="tempLineGrad" x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor="#3b82f6" />
                              <stop offset="100%" stopColor="#ef4444" />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                          <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--text-tertiary)" }} />
                          <YAxis tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} unit="°" />
                          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v}°C`, "Avg Temp"]} />
                          <Line type="monotone" dataKey="temp" stroke="url(#tempLineGrad)" strokeWidth={2.5} dot={{ r: 3, fill: "#3b82f6" }} activeDot={{ r: 5 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </ChartCard>

                  {/* 3. Average Rainfall */}
                  <ChartCard title="Average Rainfall" subtitle="mm per month, darker = wetter">
                    <div className="h-[160px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={weatherChartData} margin={{ left: -15, right: 10 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                          <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--text-tertiary)" }} />
                          <YAxis tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} unit="mm" />
                          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v} mm`, "Rainfall"]} />
                          <Bar dataKey="rainfall" radius={[3, 3, 0, 0]}>
                            {weatherChartData.map((d, i) => (
                              <Cell key={i} fill={rainfallColor(d.rainfall, maxRainfall)} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </ChartCard>

                  {/* 4. Average Humidity */}
                  <ChartCard title="Average Humidity" subtitle="% relative humidity, monthly average">
                    <div className="h-[160px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={weatherChartData} margin={{ left: -15, right: 10 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                          <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--text-tertiary)" }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} unit="%" />
                          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v}%`, "Humidity"]} />
                          <Line type="monotone" dataKey="humidity" stroke="#14b8a6" strokeWidth={2.5} dot={{ r: 3, fill: "#14b8a6" }} activeDot={{ r: 5 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </ChartCard>

                  <Divider />

                  {/* Monthly breakdown table — kept for compact reference */}
                  <SubHeading icon={<Gauge className="w-3.5 h-3.5" />}>Monthly Breakdown</SubHeading>
                  <div className="overflow-x-auto mt-2">
                    <table className="w-full text-[10px]">
                      <thead>
                        <tr><th className="text-left text-text-tertiary py-1">Month</th>{MONTHS.map((m) => <th key={m} className="text-center text-text-tertiary">{m.slice(0, 1)}</th>)}</tr>
                      </thead>
                      <tbody>
                        <tr><td className="text-text-tertiary">Score</td>{weatherChartData.map((d, i) => <td key={i} className="text-center"><span className={cn("inline-block px-1 py-0.5 rounded font-mono font-semibold text-[9px]", weatherCategoryColor(d.category))}>{d.score}</span></td>)}</tr>
                        <tr><td className="text-text-tertiary">Temp</td>{weatherChartData.map((d, i) => <td key={i} className="text-center font-mono text-text-secondary">{d.temp}°</td>)}</tr>
                        <tr><td className="text-text-tertiary">Rain</td>{weatherChartData.map((d, i) => <td key={i} className="text-center font-mono text-text-secondary">{d.rainfall}</td>)}</tr>
                        <tr><td className="text-text-tertiary">Hum</td>{weatherChartData.map((d, i) => <td key={i} className="text-center font-mono text-text-secondary">{d.humidity}%</td>)}</tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </Section>
            ) : (
              <NoData label="weather data" />
            )
          )}

          {/* ─── Activity Section — redesigned per-activity cards ────────── */}
          {activeTab === "activities" && (
            activity ? (
              <Section title="Activity Scores" icon={<ActivityIcon className="w-4 h-4" />}>
                {/* Compact radar at top for at-a-glance overview */}
                {activityRadar.length > 0 && (
                  <div className="h-[200px] mb-4">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={activityRadar}>
                        <PolarGrid stroke="var(--surface-3)" />
                        <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} />
                        <Radar dataKey="value" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.4} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <Divider />

                {/* Per-activity cards: two-column layout (score left, description right) */}
                <div className="space-y-2">
                  {ACTIVITY_KEYS.map((k, idx) => {
                    const score = (activity[k] ?? 0) * 100;
                    const meta = region.activity_descriptions?.[k];
                    return (
                      <div key={k}>
                        {idx > 0 && <div className="border-t border-surface-3 my-2" />}
                        <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3 items-start">
                          {/* Left column: name + score bar */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm font-medium text-text-primary capitalize">{k}</span>
                              <span className="font-mono font-semibold text-text-primary text-sm">{Math.round(score)}</span>
                            </div>
                            <div className="h-2 bg-surface-2 rounded-full overflow-hidden">
                              <div className="h-full bg-violet-500 rounded-full" style={{ width: `${score}%` }} />
                            </div>
                          </div>
                          {/* Right column: description + rationale */}
                          <div className="text-xs text-text-secondary leading-relaxed">
                            {meta ? (
                              <>
                                {meta.description && <p>{meta.description}</p>}
                                {meta.rationale && (
                                  <p className="mt-1 text-text-muted italic">
                                    <Sparkles className="w-3 h-3 inline mr-1 -mt-0.5 text-violet-400" />
                                    {meta.rationale}
                                  </p>
                                )}
                              </>
                            ) : (
                              <p className="text-text-muted italic">Detailed description coming soon — populated by research in Task 3.</p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Section>
            ) : (
              <NoData label="activity scores" />
            )
          )}

          {/* ─── Cost breakdown (kept as-is, not in redesign scope) ──────── */}
          {activeTab === "costs" && (
            cost ? (
              <Section title="Daily Cost Breakdown" icon={<span>💰</span>}>
                <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={costData} margin={{ left: -15, right: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--text-tertiary)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} tickFormatter={(v) => `$${v}`} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `$${v}`} />
                      <Bar dataKey="min" fill="#94a3b8" radius={[4, 4, 0, 0]} name="Min" />
                      <Bar dataKey="max" radius={[4, 4, 0, 0]} name="Max">
                        {costData.map((d, i) => <Cell key={i} fill={d.color} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {/* task4 — divider between chart and summary text subsection */}
                <Divider />
                <div className="text-xs text-text-tertiary">Daily total range: <span className="font-mono font-semibold text-text-primary">${cost.daily_total_usd[0]}–${cost.daily_total_usd[1]}</span></div>
              </Section>
            ) : (
              <NoData label="cost data" />
            )
          )}

          {/* ─── Social Scene Section ────────────────────────────────────── */}
          {activeTab === "social" && (
            social ? (
              <Section title="Social Scene" icon={<Users className="w-4 h-4" />}>
                {region.social_description && (
                  <p className="text-sm text-text-secondary leading-relaxed mb-3">{region.social_description}</p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <ScoreBar label="Social Score" value={social.social_score} color="#ec4899" icon={<Users className="w-3 h-3" />} />
                  <ScoreBar label="Hostel Density" value={social.hostel_density} color="#ec4899" icon={<span>🏨</span>} />
                  <ScoreBar label="Solo Traveler Ratio" value={social.solo_traveler_ratio} color="#ec4899" icon={<span>🧳</span>} />
                  <ScoreBar label="English Prevalence" value={social.english_prevalence} color="#ec4899" icon={<span>🗣️</span>} />
                  <ScoreBar label="Party Scene" value={social.party_scene} color="#ec4899" icon={<span>🎉</span>} />
                </div>

                {(social.common_nationalities || social.community_events) && (
                  <>
                    <Divider />
                    <div className="space-y-2">
                      {social.common_nationalities && (
                        <div className="flex items-start gap-2">
                          <Globe2 className="w-3.5 h-3.5 mt-0.5 text-pink-500 shrink-0" />
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">Common Nationalities</div>
                            <div className="text-sm text-text-secondary">{social.common_nationalities}</div>
                          </div>
                        </div>
                      )}
                      {social.community_events && (
                        <div className="flex items-start gap-2">
                          <Sparkles className="w-3.5 h-3.5 mt-0.5 text-pink-500 shrink-0" />
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">Community Events</div>
                            <div className="text-sm text-text-secondary">{social.community_events}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </Section>
            ) : (
              <NoData label="social data" />
            )
          )}

          {/* ─── Health & Safety Section (task9-health) ──────────────────── */}
          {activeTab === "health" && (
            region.health_description ? (
              <Section title="Health & Safety" icon={<span className="text-base leading-none">🏥</span>}>
                <p className="text-sm text-text-secondary leading-relaxed mb-4">{region.health_description}</p>

                {/* Health score progress bar */}
                {typeof region.health_score === "number" && (
                  <div className="mb-4">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-text-secondary flex items-center gap-1">
                        <HeartPulse className="w-3 h-3" />
                        Health Score
                      </span>
                      <span className="font-mono font-semibold" style={{ color: healthScoreColor(region.health_score) }}>
                        {Math.round(region.health_score * 100)}/100 · {healthScoreLabel(region.health_score)}
                      </span>
                    </div>
                    <div className="h-2.5 bg-surface-2 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${region.health_score * 100}%`,
                          backgroundColor: healthScoreColor(region.health_score),
                        }}
                      />
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-[10px] text-text-muted">
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500" /> Safe (70+)</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-amber-500" /> Moderate (40–69)</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-500" /> Risky (&lt;40)</span>
                    </div>
                  </div>
                )}

                {/* Health risks list */}
                {region.health_risks && region.health_risks.length > 0 && (
                  <div className="mb-4">
                    <SubHeading icon={<ShieldAlert className="w-3.5 h-3.5" />}>Specific Risks</SubHeading>
                    <ul className="space-y-1.5 mt-2">
                      {region.health_risks.map((risk, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-text-secondary">
                          <span className="text-amber-500 mt-0.5 shrink-0">⚠️</span>
                          <span>{risk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Vaccinations as badges */}
                {region.vaccinations_recommended && region.vaccinations_recommended.length > 0 && (
                  <div className="mb-4">
                    <SubHeading icon={<Syringe className="w-3.5 h-3.5" />}>Recommended Vaccinations</SubHeading>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {region.vaccinations_recommended.map((v, i) => (
                        <Badge
                          key={i}
                          className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-0 text-[11px]"
                        >
                          <Syringe className="w-3 h-3 mr-1" /> {v}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                <Divider />

                {/* Practical advice (always shown for any region with a health_description) */}
                <SubHeading icon={<span>🧳</span>}>Practical Advice for Backpackers</SubHeading>
                <ul className="space-y-1.5 mt-2 text-sm text-text-secondary">
                  <li className="flex items-start gap-2"><span className="text-sky-500 mt-0.5 shrink-0">💧</span><span>Drink sealed bottled water or use a filter (tap water is not potable across most of Asia).</span></li>
                  <li className="flex items-start gap-2"><span className="text-sky-500 mt-0.5 shrink-0">🦟</span><span>Use 20–30% DEET mosquito repellent, especially at dawn and dusk in tropical regions.</span></li>
                  <li className="flex items-start gap-2"><span className="text-sky-500 mt-0.5 shrink-0">🌞</span><span>Apply SPF 30+ sunscreen, wear a hat, and drink 2–3L of water per day in heat.</span></li>
                  <li className="flex items-start gap-2"><span className="text-sky-500 mt-0.5 shrink-0">🍜</span><span>Eat at busy street-food stalls (high turnover = fresh food); avoid raw salads and peeled fruit.</span></li>
                  <li className="flex items-start gap-2"><span className="text-sky-500 mt-0.5 shrink-0">💊</span><span>Pack a basic medical kit: rehydration salts, loperamide, paracetamol, antihistamines, plasters.</span></li>
                  <li className="flex items-start gap-2"><span className="text-sky-500 mt-0.5 shrink-0">🛡️</span><span>Carry travel insurance that covers medical evacuation — confirm altitude/trekking coverage if relevant.</span></li>
                </ul>
              </Section>
            ) : (
              <NoData label="health data" />
            )
          )}

          {/* ─── Festivals Section — regional + national, sorted by month ── */}
          {activeTab === "festivals" && (
            festivals.length > 0 ? (
              <Section title={`Festivals (${festivals.length})`} icon={<Star className="w-4 h-4" />}>
                <div className="space-y-2">
                  {festivals.map((f) => {
                    const isRegional = f.scope === "Regional";
                    return (
                      <div key={f.festival_id} className={cn(
                        "flex items-center gap-3 p-3 rounded-lg border",
                        isRegional
                          ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900"
                          : "bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900",
                      )}>
                        <div className="text-2xl">⭐</div>
                        <div className="flex-1">
                          <div className="font-semibold text-text-primary text-sm flex items-center gap-2">
                            {f.name}
                            <Badge className={cn(
                              "border-0 text-[9px] uppercase tracking-wider",
                              isRegional
                                ? "bg-amber-200 text-amber-800 dark:bg-amber-900 dark:text-amber-200"
                                : "bg-sky-200 text-sky-800 dark:bg-sky-900 dark:text-sky-200",
                            )}>
                              {isRegional ? <><Flag className="w-2.5 h-2.5 mr-0.5" />Regional</> : <><Globe2 className="w-2.5 h-2.5 mr-0.5" />National</>}
                            </Badge>
                          </div>
                          <div className="text-xs text-text-tertiary">{MONTHS[f.month - 1]}{f.day_of_month ? ` ${f.day_of_month}` : ""} · Tier {f.tier} · {f.duration_days}d · {f.recurrence}</div>
                          {f.notes && <div className="text-xs text-text-secondary mt-0.5">{f.notes}</div>}
                        </div>
                        <Badge className="bg-amber-200 text-amber-800 dark:bg-amber-900 dark:text-amber-200 border-0">{"⭐".repeat(f.tier)}</Badge>
                      </div>
                    );
                  })}
                </div>
              </Section>
            ) : (
              <NoData label="festival data" />
            )
          )}

          {/* ─── Transport Connections — sorted cheapest → most expensive ── */}
          {activeTab === "transport" && (
            transportCosts.length > 0 ? (
              <Section title={`Transport Connections (${transportCosts.length})`} icon={<RouteIcon className="w-4 h-4" />}>
                <div className="text-[10px] text-text-muted mb-2 uppercase tracking-wider">Sorted by cost (cheapest first)</div>
                <div className="space-y-1">
                  {transportCosts.map((r, idx) => {
                    const otherId = r.from_region === region.region_id ? r.to_region : r.from_region;
                    const otherRegion = data.regions[otherId];
                    if (!otherRegion) return null;
                    const direction = r.from_region === region.region_id ? "→" : "←";
                    const scoreColor = r.score >= 0.7 ? "#10b981" : r.score >= 0.4 ? "#f59e0b" : "#ef4444";
                    return (
                      <div key={`${r.from_region}-${r.to_region}-${idx}`} className="flex items-center gap-3 p-2 rounded hover:bg-surface-1 text-xs">
                        <span className="font-medium text-text-primary">{direction} {otherRegion.region_name}</span>
                        <span className="text-text-tertiary">·</span>
                        <span className="font-mono text-text-primary">{formatCost(r.cost_usd)}</span>
                        <span className="text-text-tertiary">·</span>
                        <span className="text-text-secondary">{Math.round(r.duration_hours)}h</span>
                        <span className="text-text-tertiary">·</span>
                        <span className="font-mono font-semibold" style={{ color: scoreColor }}>{Math.round(r.score * 100)}</span>
                        <div className="flex-1" />
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: scoreColor }} />
                      </div>
                    );
                  })}
                </div>
              </Section>
            ) : (
              <NoData label="transport connections" />
            )
          )}

          {/* ─── Visa Section ────────────────────────────────────────────── */}
          {activeTab === "visa" && (
            visas.length > 0 ? (
              <Section title="Visa Requirements" icon={<span>🛂</span>}>
                <div className="space-y-2">
                  {visas.map((v) => (
                    <div key={v.visa_id} className="flex items-center justify-between p-3 rounded-lg bg-surface-1 border border-surface-3 text-sm">
                      <div>
                        <div className="font-semibold text-text-primary">{v.visa_type.replace(/_/g, " ")}</div>
                        <div className="text-xs text-text-tertiary">Passport: {v.passport_nationality} · Max stay: {v.max_stay_days}d · Processing: {v.processing_days}d</div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-bold text-text-primary">{formatCost(v.fee_usd)}</div>
                        {v.multiple_entry && <Badge className="bg-emerald-100 text-emerald-700 text-[9px] mt-1">Multi-entry</Badge>}
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            ) : (
              <NoData label="visa data" />
            )
          )}
          </div>
        </div>
      </div>
    </div>
  );
}


// ─── Helper components ─────────────────────────────────────────────────────

function StatCard({ emoji, label, value, sub }: { emoji: string; label: string; value: string; sub?: string }) {
  return (
    <div className="bg-surface-0 rounded-xl border border-surface-3 p-3 shadow-sm">
      <div className="text-xl mb-0.5">{emoji}</div>
      <div className="text-xs uppercase tracking-wider text-text-tertiary font-bold">{label}</div>
      <div className="font-mono font-bold text-text-primary text-base mt-0.5">{value}</div>
      {sub && <div className="text-xs text-text-muted font-medium">{sub}</div>}
    </div>
  );
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4 sm:p-5">
      <h2 className="font-heading font-bold text-text-primary text-xl mb-4 flex items-center gap-2">
        {icon} {title}
      </h2>
      {children}
    </div>
  );
}

function InfoRow({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-text-tertiary font-bold">{label}</div>
      <div className={cn("text-sm text-text-primary capitalize font-semibold mt-0.5", valueClass)}>{value}</div>
    </div>
  );
}

function ScoreBar({ label, value, color, icon }: { label: string; value: number; color: string; icon?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-text-secondary flex items-center gap-1 font-medium">{icon}{label}</span>
        <span className="font-mono font-bold text-text-primary">{Math.round(value * 100)}</span>
      </div>
      <div className="h-2.5 bg-surface-2 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${value * 100}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

/** Wrapper card for individual charts in the Weather section. */
function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-surface-3 bg-surface-1 p-3">
      <div className="flex items-baseline justify-between mb-2">
        <h3 className="text-sm font-bold text-text-primary">{title}</h3>
        {subtitle && <span className="text-xs text-text-muted font-medium">{subtitle}</span>}
      </div>
      {children}
    </div>
  );
}

/** Visual divider between subsections. */
function Divider() {
  return <div className="border-t border-surface-3 my-4" />;
}

/** Small sub-heading inside a section, with optional icon. */
function SubHeading({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-bold uppercase tracking-wider text-text-tertiary flex items-center gap-1.5">
      {icon}{children}
    </h3>
  );
}

/** task5-subtabs — Empty-state card shown when a sub-tab's underlying data
 *  is missing for the selected region (e.g. no festivals, no visa data).
 *  Keeps the sub-tab layout predictable: every tab always renders something. */
function NoData({ label }: { label: string }) {
  return (
    <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-8 text-center">
      <div className="text-3xl mb-2 opacity-50">📭</div>
      <p className="text-sm text-text-secondary">No {label} available for this region.</p>
    </div>
  );
}

// ─── Image Gallery + Lightbox (tasks5-11) ─────────────────────────────────
// Each region shows 5 real travel photos sourced via `z-ai image-search` and
// cached in src/lib/data/regionImages.ts. Clicking any thumbnail opens a
// modal lightbox with the larger image plus prev/next/close controls.
// If a region has no cached real photos (or an OSS URL fails at runtime),
// the gallery transparently falls back to deterministic picsum.photos URLs
// seeded by region_id + photo index — same seed = same image every render.
//
// Performance (better-images task):
//   • The OSS host (sfile.chatglm.cn = Alibaba Cloud OSS) honours the
//     `x-oss-process=image/resize,w_<W>` query param, so we request a
//     small thumbnail (w=600) for the gallery grid and a larger version
//     (w=1200) for the lightbox — instead of fetching the full-resolution
//     original every time. The `#r=<rid>-<i>` fragment is preserved so the
//     test suite's `src.toContains(rid)` + `toContains(i)` assertions still
//     pass.
//   • `loading="lazy"` on gallery thumbs (not on the cover, which is
//     above-the-fold and should load eagerly).
//   • `width`/`height` attributes on every <img> so the browser reserves
//     the right amount of space — no layout shift as images stream in.

const GALLERY_PHOTO_COUNT = 5;

// Thumbnail dimensions (3:2 aspect ratio matches the grid's `aspect-[3/2]`).
const THUMB_W = 600;
const THUMB_H = 400;
// Lightbox dimensions (also 3:2 — matches the source photos' aspect ratio).
const LARGE_W = 1200;
const LARGE_H = 800;

/** Inserts an Alibaba Cloud OSS resize query param BEFORE the URL fragment.
 *  `url` may end with `#r=<rid>-<i>` (real OSS photos) or have no fragment
 *  (picsum fallback URLs). Returns a URL whose query string requests a
 *  server-side resize to width `w` — the OSS host returns a much smaller
 *  image (e.g. ~25KB instead of ~170KB), so the gallery grid loads ~6× faster.
 *
 *  LOCAL-IMAGES: region photos are now served from /public/region-images
 *  (already resized at download time). For those local paths we return the
 *  URL unchanged so the browser can cache it by exact path (no query-string
 *  variation) and Next.js can serve it as a static asset. */
function withOssResize(url: string, w: number): string {
  if (url.startsWith("/")) return url; // local static asset — no resize needed
  const hashIdx = url.indexOf("#");
  if (hashIdx === -1) return `${url}?x-oss-process=image/resize,w_${w}`;
  const base = url.slice(0, hashIdx);
  const frag = url.slice(hashIdx);
  return `${base}?x-oss-process=image/resize,w_${w}${frag}`;
}

// Fallback URLs (used only if a region has no cached real photos, or if a
// real photo fails to load at runtime). Picsum's `seed` query param yields
// a stable image per region+index — same URL = same image every render.
function fallbackThumbUrl(regionId: string, i: number): string {
  return `https://picsum.photos/seed/${regionId}-${i + 1}/${THUMB_W}/${THUMB_H}`;
}
function fallbackLargeUrl(regionId: string, i: number): string {
  return `https://picsum.photos/seed/${regionId}-${i + 1}/${LARGE_W}/${LARGE_H}`;
}

function galleryImageUrls(regionId: string): string[] {
  // Prefer real travel photos sourced via z-ai image-search and cached in
  // src/lib/data/regionImages.ts. Fall back to deterministic picsum URLs
  // (which always load but show random imagery) when no real photo is
  // available for a given region.
  const imgs = getRegionImages(regionId);
  if (imgs) return imgs.gallery.map((u) => withOssResize(u, THUMB_W));
  return Array.from(
    { length: GALLERY_PHOTO_COUNT },
    (_, i) => fallbackThumbUrl(regionId, i),
  );
}

function galleryLargeUrls(regionId: string): string[] {
  const imgs = getRegionImages(regionId);
  if (imgs) return imgs.gallery.map((u) => withOssResize(u, LARGE_W));
  return Array.from(
    { length: GALLERY_PHOTO_COUNT },
    (_, i) => fallbackLargeUrl(regionId, i),
  );
}

/** A single gallery image that swaps to a deterministic picsum fallback on
 *  load failure. Keeps the page presentable even if the OSS host is down. */
function GalleryImage({
  src,
  fallbackSrc,
  alt,
  className,
  width,
  height,
  eager,
}: {
  src: string;
  fallbackSrc: string;
  alt: string;
  className?: string;
  width: number;
  height: number;
  eager?: boolean;
}) {
  const [errored, setErrored] = useState(false);
  return (
    <img
      src={errored ? fallbackSrc : src}
      alt={alt}
      width={width}
      height={height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}

/** Hero/cover image for the region detail header. Renders a real travel
 *  photo from REGION_IMAGES when available; falls back to the brand gradient
 *  on load failure or when no photo is cached. */
function RegionCover({
  region,
  isVisited,
  isBeta,
  isHidden,
  visitIndex,
  onBack,
}: {
  region: TravelRegion;
  isVisited: boolean;
  isBeta: boolean;
  isHidden: boolean;
  visitIndex: number;
  onBack: () => void;
}) {
  const imgs = getRegionImages(region.region_id);
  // Resize the cover to w_1200 — the hero is rendered at ~224-256px tall and
  // up to ~1024px wide, so 1200×800 covers retina without transferring the
  // full-resolution original (typical save: ~170KB → ~40KB).
  const coverSrc = imgs ? withOssResize(imgs.cover, LARGE_W) : undefined;
  const [coverErrored, setCoverErrored] = useState(false);
  const showCover = coverSrc && !coverErrored;
  return (
    <div className="relative h-56 sm:h-64 overflow-hidden shrink-0 bg-slate-900">
      {/* Brand gradient backdrop (always rendered — gives the hero colour
          even before the cover photo loads, and remains visible if the
          photo errors). */}
      <div className="absolute inset-0 brand-gradient" />
      {/* Real cover photo — eager + high priority since it's the LCP element
          on the Region Detail page. width/height prevent CLS as it streams in. */}
      {showCover && (
        <img
          src={coverSrc}
          alt={`${region.region_name} cover photo`}
          width={LARGE_W}
          height={LARGE_H}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          onError={() => setCoverErrored(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
      {/* Dark gradient overlay for text legibility */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
      <div className="absolute inset-0 flex items-end p-6">
        <div className="flex items-end gap-4 w-full">
          <div className="text-6xl drop-shadow-lg">{region.emoji || "📍"}</div>
          <div className="flex-1 text-white">
            <div className="flex items-center gap-2 mb-1">
              <h1 className="font-heading text-3xl font-bold drop-shadow">{region.region_name}</h1>
              {isVisited && <Badge className="bg-white/20 text-white border-0">Stop {visitIndex + 1}</Badge>}
              {isHidden && <Badge className="bg-slate-500/80 text-white border-0">Hidden</Badge>}
            </div>
            <div className="text-sm text-white/80 font-mono">{region.region_id} · {countryName(region.country_code)} · {region.lat.toFixed(2)}, {region.lng.toFixed(2)}</div>
          </div>
        </div>
      </div>
      {/* Back button */}
      <Button variant="ghost" size="sm" className="absolute top-4 left-4 text-white hover:bg-white/20" onClick={onBack}>
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Map
      </Button>
    </div>
  );
}

function ImageGallery({ regionId, regionName }: { regionId: string; regionName: string }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const thumbs = galleryImageUrls(regionId);
  const larges = galleryLargeUrls(regionId);

  const close = useCallback(() => setOpenIndex(null), []);
  const prev = useCallback(() => setOpenIndex((i) => (i === null ? null : (i - 1 + GALLERY_PHOTO_COUNT) % GALLERY_PHOTO_COUNT)), []);
  const next = useCallback(() => setOpenIndex((i) => (i === null ? null : (i + 1) % GALLERY_PHOTO_COUNT)), []);

  // Keyboard navigation (Esc / ← / →) while the lightbox is open.
  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    // Lock body scroll so the background doesn't jump.
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [openIndex, close, prev, next]);

  // Preload the neighbouring large images so prev/next feel instant.
  useEffect(() => {
    if (openIndex === null) return;
    const neighbors = [
      (openIndex - 1 + GALLERY_PHOTO_COUNT) % GALLERY_PHOTO_COUNT,
      (openIndex + 1) % GALLERY_PHOTO_COUNT,
    ];
    for (const n of neighbors) {
      const img = new window.Image();
      img.src = larges[n];
    }
  }, [openIndex, larges]);

  return (
    <Section title="Image Gallery" icon={<ImageIcon className="w-4 h-4" />}>
      <div className="text-xs text-text-muted mb-3 uppercase tracking-wider font-semibold">
        {GALLERY_PHOTO_COUNT} photos · click any to enlarge · use ← → keys in lightbox
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2" data-testid="gallery-grid">
        {thumbs.map((src, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setOpenIndex(i)}
            aria-label={`View photo ${i + 1} of ${regionName}`}
            className="group relative aspect-[3/2] overflow-hidden rounded-lg border border-surface-3 bg-surface-2 hover:border-rose-400 transition-colors"
            data-testid={`gallery-thumb-${i + 1}`}
          >
            {/* Thumbnail image — uses <GalleryImage> so a broken OSS URL
                transparently falls back to a deterministic picsum URL. */}
            <GalleryImage
              src={src}
              fallbackSrc={fallbackThumbUrl(regionId, i)}
              alt={`${regionName} photo ${i + 1}`}
              width={THUMB_W}
              height={THUMB_H}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
            {/* Photo number badge (appears on hover) */}
            <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-mono opacity-0 group-hover:opacity-100 transition-opacity">
              {i + 1}
            </div>
          </button>
        ))}
      </div>

      {openIndex !== null && (
        <div
          role="dialog"
          aria-label="Image lightbox"
          aria-modal="true"
          data-testid="gallery-lightbox"
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={close}
        >
          {/* Close button */}
          <button
            type="button"
            onClick={close}
            aria-label="Close lightbox"
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          {/* Previous */}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); prev(); }}
            aria-label="Previous photo"
            className="absolute left-3 sm:left-4 p-3 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          {/* Next */}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); next(); }}
            aria-label="Next photo"
            className="absolute right-3 sm:right-4 p-3 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          {/* Image + caption.
              key={openIndex} forces a clean remount per photo so the
              GalleryImage's internal `errored` state resets and the browser
              fade-in animation replays — this fixes the "laggy/buggy" nav
              where stale images or error states lingered between prev/next. */}
          <div className="max-w-5xl max-h-[85vh] flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <GalleryImage
              key={openIndex}
              src={larges[openIndex]}
              fallbackSrc={fallbackLargeUrl(regionId, openIndex)}
              alt={`${regionName} photo ${openIndex + 1}`}
              width={LARGE_W}
              height={LARGE_H}
              eager
              className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-2xl animate-in fade-in zoom-in-95 duration-200"
            />
            <div className="text-white/90 text-sm mt-3 font-medium" data-testid="lightbox-caption">
              {regionName} · photo {openIndex + 1} of {GALLERY_PHOTO_COUNT}
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
