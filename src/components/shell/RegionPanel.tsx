"use client";

import { useUIStore } from "@/stores/uiStore";
import { useItineraryStore } from "@/stores/itineraryStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { countryFlag, countryName, formatCost, weatherCategoryColor } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { X, Plus, MapPin, Cloud, Target, Users, FileCheck, Maximize2, Eye, EyeOff } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, Radar,
} from "recharts";
import { ACTIVITY_KEYS } from "@/types";

export function RegionPanel() {
  const selectedRegionId = useUIStore((s) => s.selectedRegionId);
  const closeRegionPanel = useUIStore((s) => s.closeRegionPanel);
  const openRegionDetail = useUIStore((s) => s.openRegionDetail);
  const addVisit = useItineraryStore((s) => s.addVisit);
  const setView = useUIStore((s) => s.setView);
  const toggleRegionHidden = useUIStore((s) => s.toggleRegionHidden);
  const hiddenRegions = useUIStore((s) => s.hiddenRegions);
  const [tab, setTab] = useState<"overview" | "weather" | "activities" | "social" | "visa">("overview");

  const data = getEffectiveDataBundle();
  const region = selectedRegionId ? data.regions[selectedRegionId] : null;
  const isHidden = selectedRegionId ? hiddenRegions.has(selectedRegionId) : false;

  if (!region) return null;

  const weather = data.weather.filter((w) => w.region_id === region.region_id);
  const social = data.social[region.region_id];
  const activity = data.activity[region.region_id];
  const visas = data.visas.filter((v) => v.country_code === region.country_code);
  const festivals = data.festivals.filter((f) => f.region_id === region.region_id);
  const cost = data.costs[region.region_id];

  const activityRadar = activity
    ? ACTIVITY_KEYS.map((k) => ({ subject: k.slice(0, 4), value: Math.round((activity[k] ?? 0) * 100) }))
    : [];

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  return (
    <AnimatePresence>
      <motion.div
        initial={{ width: 0, opacity: 0 }}
        animate={{ width: 360, opacity: 1 }}
        exit={{ width: 0, opacity: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className="shrink-0 w-[360px] max-w-[90vw] bg-surface-0 border-l border-surface-3 shadow-lg flex flex-col overflow-hidden"
      >
        {/* Header — Task 2: show flag + region emoji */}
        <div className="p-4 border-b border-surface-3 bg-gradient-to-br from-surface-1 to-surface-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-3xl shrink-0">{region.emoji || "📍"}</span>
              <div className="min-w-0">
                <h2 className="font-heading font-bold text-text-primary text-lg leading-tight truncate flex items-center gap-1.5">
                  {countryFlag(region.country_code)} {region.region_name}
                </h2>
                <div className="text-xs text-text-tertiary font-mono">{region.region_id} · {countryName(region.country_code)}</div>
              </div>
            </div>
            <Button variant="ghost" size="icon" className="shrink-0 h-8 w-8" onClick={closeRegionPanel} aria-label="Close region panel" title="Close">
              <X className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-text-secondary mt-2 line-clamp-2">{region.attractions}</p>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-surface-3 px-2 shrink-0 overflow-x-auto" role="tablist" aria-label="Region details">
          {([
            { k: "overview", l: "Overview", icon: MapPin },
            { k: "weather", l: "Weather", icon: Cloud },
            { k: "activities", l: "Activities", icon: Target },
            { k: "social", l: "Social", icon: Users },
            { k: "visa", l: "Visa", icon: FileCheck },
          ] as const).map(({ k, l, icon: Icon }) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              role="tab"
              aria-selected={tab === k}
              aria-controls={`panel-${k}`}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap",
                tab === k ? "border-rose-500 text-rose-600" : "border-transparent text-text-tertiary hover:text-text-primary",
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              {l}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4" role="tabpanel" id={`panel-${tab}`}>
          {tab === "overview" && (
            <div className="space-y-3">
              <InfoRow label="Climate" value={region.climate_zone.replace(/_/g, " ")} />
              <InfoRow label="Elevation" value={`${region.max_elevation_m} m (${region.elevation_profile.replace(/_/g, " ")})`} />
              <InfoRow label="Coordinates" value={`${region.lat.toFixed(2)}, ${region.lng.toFixed(2)}`} mono />
              {region.recommended_duration_days && (
                <InfoRow label="Recommended duration" value={`${region.recommended_duration_days[0]}–${region.recommended_duration_days[1]} days`} />
              )}
              <InfoRow label="Daily budget" value={`$${region.daily_budget_usd[0]}–$${region.daily_budget_usd[1]}`} />
              <InfoRow label="Health risk" value={`${Math.round(region.health_risk_score * 100)}/100`} />
              <InfoRow label="Connectivity" value={`${Math.round(region.connectivity_score * 100)}/100`} />
              {region.requires_acclimatization && (
                <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 text-xs text-rose-700 dark:text-rose-300">
                  ⚠️ Acclimatization required for high altitude
                </div>
              )}
              <div>
                <div className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wider mb-1.5">Peak months</div>
                <div className="flex flex-wrap gap-1">
                  {region.peak_months.map((m) => (
                    <Badge key={m} className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-[10px]">{months[m - 1]}</Badge>
                  ))}
                </div>
              </div>
              {festivals.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wider mb-1.5">Festivals ({festivals.length})</div>
                  <div className="space-y-1">
                    {festivals.map((f) => (
                      <div key={f.festival_id} className="text-xs p-2 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                        <span className="font-semibold">⭐ {f.name}</span>
                        <span className="text-text-tertiary"> · {months[f.month - 1]} · Tier {f.tier}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "weather" && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wider mb-1">Weather by half-month</div>
              <div className="overflow-x-auto">
                <table className="text-[10px] w-full">
                  <thead>
                    <tr>
                      <th className="px-1 py-1 text-left text-text-tertiary">Half</th>
                      {months.map((m) => <th key={m} className="px-1 py-1 text-center text-text-tertiary">{m.slice(0, 1)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {[1, 2].map((half) => (
                      <tr key={half}>
                        <td className="px-1 py-1 text-text-tertiary font-mono">H{half}</td>
                        {months.map((_, mIdx) => {
                          const w = weather.find((x) => x.month === mIdx + 1 && x.half === half);
                          if (!w) return <td key={mIdx} className="px-1 py-1 text-center text-text-muted">—</td>;
                          return (
                            <td key={mIdx} className="px-1 py-1 text-center">
                              <span className={cn("inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold", weatherCategoryColor(w.weather_category))}>
                                {Math.round(w.weather_score * 100)}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="text-[10px] text-text-tertiary mt-2">Numbers = weather score (0–100). Color = category.</div>
              {weather.length > 0 && (
                // P1-9: compute true annual averages instead of showing weather[0]
                // (January H1) mislabeled as "Avg temp"
                (() => {
                  const avg = (sel: (w: typeof weather[0]) => number) =>
                    (weather.reduce((s, w) => s + sel(w), 0) / weather.length);
                  const avgTemp = avg((w) => w.temp_avg_c);
                  const maxTemp = Math.max(...weather.map((w) => w.temp_avg_c));
                  const minTemp = Math.min(...weather.map((w) => w.temp_avg_c));
                  const avgRain = avg((w) => w.rainfall_mm);
                  const avgHumidity = avg((w) => w.humidity_pct);
                  const avgUV = avg((w) => w.uv_index);
                  return (
                    <div className="mt-3 space-y-1 text-xs">
                      <InfoRow label="Avg temp (year)" value={`${avgTemp.toFixed(0)}°C (${minTemp}–${maxTemp}°C)`} />
                      <InfoRow label="Avg rainfall" value={`${avgRain.toFixed(0)} mm/mo`} />
                      <InfoRow label="Avg humidity" value={`${avgHumidity.toFixed(0)}%`} />
                      <InfoRow label="Avg UV index" value={avgUV.toFixed(1)} />
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {tab === "activities" && (
            <div className="space-y-3">
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={activityRadar}>
                    <PolarGrid stroke="var(--surface-3)" />
                    <PolarAngleAxis dataKey="subject" tick={{ fontSize: 9, fill: "var(--text-tertiary)" }} />
                    <Radar dataKey="value" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.3} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ACTIVITY_KEYS.map((k) => (
                  <div key={k} className="flex items-center justify-between text-xs p-1.5 rounded bg-surface-1">
                    <span className="text-text-secondary capitalize">{k}</span>
                    <span className="font-mono font-semibold text-text-primary">{activity ? Math.round((activity[k] ?? 0) * 100) : 0}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "social" && social && (
            <div className="space-y-2">
              <InfoRow label="Social score" value={`${Math.round(social.social_score * 100)}/100`} />
              <InfoRow label="Hostel density" value={`${Math.round(social.hostel_density * 100)}/100`} />
              <InfoRow label="Solo traveler ratio" value={`${Math.round(social.solo_traveler_ratio * 100)}%`} />
              <InfoRow label="English prevalence" value={`${Math.round(social.english_prevalence * 100)}%`} />
              <InfoRow label="Party scene" value={`${Math.round(social.party_scene * 100)}/100`} />
              {social.common_nationalities && <InfoRow label="Common nationalities" value={social.common_nationalities} />}
              {social.community_events && <InfoRow label="Community events" value={social.community_events} />}
            </div>
          )}

          {tab === "visa" && (
            <div className="space-y-2">
              {visas.length === 0 ? (
                <div className="text-xs text-text-tertiary text-center py-4">No visa data for {countryName(region.country_code)}</div>
              ) : (
                visas.map((v) => (
                  <div key={v.visa_id} className="p-3 rounded-lg bg-surface-1 border border-surface-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-text-primary">{v.visa_type.replace(/_/g, " ")}</span>
                      <Badge variant="outline" className="text-[9px]">{v.passport_nationality}</Badge>
                    </div>
                    <InfoRow label="Fee" value={formatCost(v.fee_usd)} />
                    <InfoRow label="Max stay" value={`${v.max_stay_days} days`} />
                    <InfoRow label="Processing" value={`${v.processing_days} days`} />
                    {v.multiple_entry && <Badge className="bg-emerald-100 text-emerald-700 text-[9px]">Multiple entry</Badge>}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="p-3 border-t border-surface-3 flex flex-col gap-2 shrink-0">
          <div className="flex gap-2">
            <Button
              className="flex-1 brand-gradient text-white border-0"
              size="sm"
              onClick={() => { addVisit(region.region_id); closeRegionPanel(); }}
            >
              <Plus className="w-4 h-4 mr-1" /> Add to Itinerary
            </Button>
            <Button variant="outline" size="sm" onClick={() => { openRegionDetail(region.region_id); closeRegionPanel(); }}>
              <Maximize2 className="w-3.5 h-3.5 mr-1" /> Full Details
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" className="flex-1 text-xs" onClick={() => { toggleRegionHidden(region.region_id); }}>
              {isHidden ? <Eye className="w-3.5 h-3.5 mr-1" /> : <EyeOff className="w-3.5 h-3.5 mr-1" />}
              {isHidden ? "Show on map" : "Hide from map"}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { setView("itinerary"); closeRegionPanel(); }}>
              View Trip
            </Button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-text-tertiary">{label}</span>
      <span className={cn("text-text-primary text-right", mono && "font-mono")}>{value}</span>
    </div>
  );
}
