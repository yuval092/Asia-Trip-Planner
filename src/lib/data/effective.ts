import type {
  DataBundle,
  TravelRegion,
  WeatherRecord,
  TransportRoute,
  TransportCost,
  FestivalEvent,
  CostRecord,
  VisaRequirement,
  ActivityScoreRecord,
  SocialScoreRecord,
  RegionId,
} from "@/types";
import {
  REGIONS,
  WEATHER,
  TRANSPORT,
  TRANSPORT_COSTS,
  SOCIAL,
  ACTIVITY,
  FESTIVALS,
  VISAS,
  COSTS,
} from "./index";
import { useDataOverridesStore } from "@/stores/dataOverridesStore";

// ───────────────────────────────────────────────────────────────────────────
// Effective Data Bundle
// Merges the static default data with user overrides from dataOverridesStore.
// The scoring engine and all views read from this merged bundle so overrides
// take effect immediately.
// ───────────────────────────────────────────────────────────────────────────

function mergeRegions(
  base: Record<string, TravelRegion>,
  overrides: Record<string, Partial<TravelRegion>>,
): Record<string, TravelRegion> {
  const out: Record<string, TravelRegion> = { ...base };
  for (const [id, patch] of Object.entries(overrides)) {
    if (out[id]) out[id] = { ...out[id], ...patch };
    // task2-data-entry: support inserting brand-new region entries
    // (added via the "+ Add Region" dialog in RegionsEditor).
    else if (patch && patch.region_id === id) out[id] = patch as TravelRegion;
  }
  return out;
}

function mergeWeather(
  base: WeatherRecord[],
  overrides: Record<string, WeatherRecord>,
): WeatherRecord[] {
  const out = [...base];
  for (const [key, rec] of Object.entries(overrides)) {
    const idx = out.findIndex(
      (w) => w.region_id === rec.region_id && w.month === rec.month && w.half === rec.half,
    );
    if (idx >= 0) out[idx] = { ...out[idx], ...rec };
    else out.push(rec);
  }
  return out;
}

function mergeTransport(
  base: TransportRoute[],
  overrides: Record<string, Partial<TransportRoute>>,
): TransportRoute[] {
  const out = [...base];
  for (const [id, patch] of Object.entries(overrides)) {
    const idx = out.findIndex((t) => t.route_id === id);
    if (idx >= 0) out[idx] = { ...out[idx], ...patch };
    // task2-data-entry: support inserting brand-new transport routes
    // (added via the "+ Add Route" dialog in TransportDataEditor).
    else if (patch && patch.route_id === id) out.push(patch as TransportRoute);
  }
  return out;
}

/** v6: merge transport cost overrides keyed by `${from_region}__${to_region}`. */
function mergeTransportCosts(
  base: TransportCost[],
  overrides: Record<string, Partial<TransportCost>>,
): TransportCost[] {
  const out = [...base];
  for (const [key, patch] of Object.entries(overrides)) {
    const [from, to] = key.split("__");
    const idx = out.findIndex((t) => t.from_region === from && t.to_region === to);
    if (idx >= 0) {
      const merged = { ...out[idx], ...patch };
      // Recompute score if cost/duration changed.
      merged.score = computeTransportCostScore(merged.cost_usd, merged.duration_hours);
      out[idx] = merged;
    } else if (patch && patch.from_region && patch.to_region) {
      const newCost: TransportCost = {
        from_region: patch.from_region,
        to_region: patch.to_region,
        cost_usd: patch.cost_usd ?? 0,
        duration_hours: patch.duration_hours ?? 1,
        score: 0,
        notes: patch.notes ?? "User-added transport cost",
      };
      newCost.score = computeTransportCostScore(newCost.cost_usd, newCost.duration_hours);
      out.push(newCost);
    }
  }
  return out;
}

/**
 * v6: score = 1 - clamp(cost/500,0,1)*0.7 - clamp(duration/48,0,1)*0.3.
 * Exported so the data editor can recompute the score on edit.
 */
export function computeTransportCostScore(costUsd: number, durationHours: number): number {
  const c = Math.max(0, Math.min(1, costUsd / 500));
  const d = Math.max(0, Math.min(1, durationHours / 48));
  return Math.round((1 - c * 0.7 - d * 0.3) * 1e4) / 1e4;
}

function mergeFestivals(
  base: FestivalEvent[],
  overrides: Record<string, Partial<FestivalEvent>>,
  added: FestivalEvent[],
  removed: string[],
): FestivalEvent[] {
  let out = base
    .filter((f) => !removed.includes(f.festival_id))
    .map((f) => overrides[f.festival_id] ? { ...f, ...overrides[f.festival_id] } : f);
  out = [...out, ...added];
  return out;
}

function mergeCosts(
  base: Record<string, CostRecord>,
  overrides: Record<string, Partial<CostRecord>>,
): Record<string, CostRecord> {
  const out: Record<string, CostRecord> = { ...base };
  for (const [id, patch] of Object.entries(overrides)) {
    if (out[id]) out[id] = { ...out[id], ...patch };
    // task2-data-entry: support inserting brand-new cost records
    // (added via the "+ Add Cost" dialog in CostsEditor).
    else if (patch && patch.region_id === id) out[id] = patch as CostRecord;
  }
  return out;
}

function mergeVisas(
  base: VisaRequirement[],
  overrides: Record<string, Partial<VisaRequirement>>,
): VisaRequirement[] {
  const out = [...base];
  for (const [id, patch] of Object.entries(overrides)) {
    const idx = out.findIndex((v) => v.visa_id === id);
    if (idx >= 0) out[idx] = { ...out[idx], ...patch };
    // task2-data-entry: support inserting brand-new visa records
    // (added via the "+ Add Visa" dialog in VisasEditor).
    else if (patch && patch.visa_id === id) out.push(patch as VisaRequirement);
  }
  return out;
}

function mergeSocial(
  base: Record<string, SocialScoreRecord>,
  overrides: Record<string, Partial<SocialScoreRecord>>,
): Record<string, SocialScoreRecord> {
  const out: Record<string, SocialScoreRecord> = { ...base };
  for (const [id, patch] of Object.entries(overrides)) {
    if (out[id]) out[id] = { ...out[id], ...patch };
    // task2-data-entry: support inserting brand-new social records
    // (added via the "+ Add Social" dialog in SocialEditor).
    else if (patch && patch.region_id === id) out[id] = patch as SocialScoreRecord;
  }
  return out;
}

function mergeActivity(
  base: Record<string, ActivityScoreRecord>,
  overrides: Record<string, Partial<ActivityScoreRecord>>,
): Record<string, ActivityScoreRecord> {
  const out: Record<string, ActivityScoreRecord> = { ...base };
  for (const [id, patch] of Object.entries(overrides)) {
    if (out[id]) out[id] = { ...out[id], ...patch };
    // task2-data-entry: support inserting brand-new activity records
    // (added via the "+ Add Activities" dialog in ActivitiesEditor).
    else if (patch) out[id] = patch as ActivityScoreRecord;
  }
  return out;
}

let cachedBundle: DataBundle | null = null;
let cachedAt = 0;
let lastOverrideSnapshot = "";

/**
 * Returns the effective data bundle (defaults merged with user overrides).
 * Results are cached for 500ms or until the override snapshot changes.
 */
export function getEffectiveDataBundle(): DataBundle {
  const store = useDataOverridesStore.getState();
  const snapshot = JSON.stringify({
    w: store.weather,
    r: store.regions,
    t: store.transport,
    tc: store.transportCosts,
    f: store.festivals,
    fa: store.festivalAdded,
    fr: store.festivalRemoved,
    c: store.costs,
    v: store.visas,
    a: store.activity,
    s: store.social,
  });

  const now = Date.now();
  if (cachedBundle && snapshot === lastOverrideSnapshot && now - cachedAt < 500) {
    return cachedBundle;
  }

  cachedBundle = {
    regions: mergeRegions(REGIONS, store.regions),
    weather: mergeWeather(WEATHER, store.weather),
    transport: mergeTransport(TRANSPORT, store.transport),
    transportCosts: mergeTransportCosts(TRANSPORT_COSTS, store.transportCosts),
    social: mergeSocial(SOCIAL, store.social),
    activity: mergeActivity(ACTIVITY, store.activity),
    festivals: mergeFestivals(FESTIVALS, store.festivals, store.festivalAdded, store.festivalRemoved),
    visas: mergeVisas(VISAS, store.visas),
    costs: mergeCosts(COSTS, store.costs),
  };
  lastOverrideSnapshot = snapshot;
  cachedAt = now;
  return cachedBundle;
}

/** Subscribe to override changes — call to invalidate cache immediately. */
export function invalidateEffectiveData() {
  cachedBundle = null;
}
