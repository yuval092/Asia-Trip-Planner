"use client";

import { create } from "zustand";
import type { RegionVisit, UserSettings, ScoreResult } from "@/types";
import { scoreItinerary } from "@/lib/engine/scoring";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { useDataOverridesStore } from "@/stores/dataOverridesStore";

// ───────────────────────────────────────────────────────────────────────────
// Score Store v3.0 — owns current ScoreResult + best-seen tracking.
// Recomputes on itinerary change (debounced 200 ms).
// Reads from the effective (merged) data bundle so overrides take effect.
// ───────────────────────────────────────────────────────────────────────────

interface ScoreState {
  result: ScoreResult;
  isComputing: boolean;
  lastRecomputeAt: number;
  bestSeen: ScoreResult | null;
  bestSeenVisits: RegionVisit[] | null;
  recompute: (visits: RegionVisit[], tripStartDate: string, settings: UserSettings) => void;
  computeNow: (visits: RegionVisit[], tripStartDate: string, settings: UserSettings) => ScoreResult;
  resetBestSeen: () => void;
}

function emptyResult(): ScoreResult {
  return {
    total: 0,
    weather: 0,
    transport: 0,
    cost: 0,
    social: 0,
    activity: 0,
    diversity: 0,
    risk: 0,
    festival: 0,
    visa: 0,
    auxiliary: {
      total_distance_km: 0,
      transport_legs: 0,
      transport_days: 0,
      transport_cost_usd: 0,
      accommodation_cost_usd: 0,
      food_cost_usd: 0,
      activity_cost_usd: 0,
      visa_cost_usd: 0,
      total_estimated_cost_usd: 0,
      countries_visited: 0,
      regions_visited: 0,
      peak_season_days: 0,
      off_season_days: 0,
      backtracking_index: 1,
    },
    warnings: [],
    blockViolations: [],
    recommendations: [],
    blocked: false,
  };
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

// Track the most recent inputs so that we can recompute on data-override
// changes (which don't flow through the itinerary store).
let lastInputs: { visits: RegionVisit[]; tripStartDate: string; settings: UserSettings } | null = null;

export const useScoreStore = create<ScoreState>((set, get) => ({
  result: emptyResult(),
  isComputing: false,
  lastRecomputeAt: 0,
  bestSeen: null,
  bestSeenVisits: null,

  recompute: (visits, tripStartDate, settings) => {
    lastInputs = { visits, tripStartDate, settings };
    set({ isComputing: true });
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      try {
        const data = getEffectiveDataBundle();
        const result = scoreItinerary(visits, tripStartDate, data, settings);
        // Track best-seen (non-blocked)
        if (!result.blocked && visits.length > 0) {
          const prev = get().bestSeen;
          if (!prev || result.total > prev.total) {
            set({ bestSeen: result, bestSeenVisits: [...visits] });
          }
        }
        set({ result, isComputing: false, lastRecomputeAt: Date.now() });
      } catch (err) {
        console.error("[scoreStore] scoreItinerary failed:", err);
        set({ isComputing: false });
      }
    }, 200);
  },

  computeNow: (visits, tripStartDate, settings) => {
    const data = getEffectiveDataBundle();
    return scoreItinerary(visits, tripStartDate, data, settings);
  },

  resetBestSeen: () => set({ bestSeen: null, bestSeenVisits: null }),
}));

/** Compute synchronously without debounce — used for what-if previews. */
export function computeScoreNow(
  visits: RegionVisit[],
  tripStartDate: string,
  settings: UserSettings,
): ScoreResult {
  const data = getEffectiveDataBundle();
  return scoreItinerary(visits, tripStartDate, data, settings);
}

// Invalidate the effective data cache whenever overrides change AND trigger a
// fresh score recompute using the most recent itinerary inputs. Without this,
// editing data (e.g. lowering a weather score) would not propagate to the
// displayed score until something else triggers recompute.
useDataOverridesStore.subscribe(() => {
  // Import lazily to avoid circular dependency at module load
  import("@/lib/data/effective").then((m) => m.invalidateEffectiveData());
  // Recompute score using the last-seen inputs (debounced).
  if (lastInputs) {
    const { visits, tripStartDate, settings } = lastInputs;
    useScoreStore.getState().recompute(visits, tripStartDate, settings);
  }
});
