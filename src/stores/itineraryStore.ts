"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { v4 as uuidv4 } from "uuid";
import type { RegionVisit, UserSettings } from "@/types";
import { DEFAULT_SETTINGS as DEFAULTS } from "@/types";
import { addDaysISO } from "@/lib/utils/date";
import { REGIONS } from "@/lib/data";
import { useScoreStore, computeScoreNow } from "./scoreStore";

// ───────────────────────────────────────────────────────────────────────────
// Itinerary Store v3.0 — owns current itinerary + trip_start_date + settings.
// Adds: insertVisitAtIndex, setVisitGap, auto-ordering, duplicate, moveTo.
// Persisted to localStorage.
// ───────────────────────────────────────────────────────────────────────────

interface ItineraryState {
  tripStartDate: string;
  visits: RegionVisit[];
  history: RegionVisit[][];
  historyIndex: number;
  settings: UserSettings;

  setStartDate: (iso: string) => void;
  addVisit: (regionId: string, durationDays?: number) => void;
  insertVisitAtIndex: (regionId: string, index: number, durationDays?: number) => void;
  removeVisit: (visitId: string) => void;
  reorderVisits: (from: number, to: number) => void;
  moveVisit: (visitId: string, direction: "up" | "down") => void;
  setVisitDuration: (visitId: string, days: number) => void;
  setVisitGap: (visitId: string, days: number) => void;
  setVisitOrder: (newOrder: RegionVisit[]) => void;
  duplicateVisit: (visitId: string) => void;
  clearItinerary: () => void;
  loadItinerary: (visits: RegionVisit[], startDate: string) => void;
  autoOrderByGeography: () => void;
  autoOrderByWeather: () => void;
  autoOrderByFestival: () => void;
  reverseOrder: () => void;

  setSettings: (s: Partial<UserSettings>) => void;
  setWeights: (w: Partial<UserSettings["weights"]>) => void;
  setActivityInterests: (a: Partial<UserSettings["activity_interests"]>) => void;

  undo: () => void;
  redo: () => void;
}

function rebuildDates(visits: RegionVisit[], startDate: string): RegionVisit[] {
  let cursor = startDate;
  return visits.map((v, idx) => {
    if (idx > 0 && v.gap_days_before > 0) {
      cursor = addDaysISO(cursor, v.gap_days_before);
    }
    const start = cursor;
    const end = addDaysISO(start, v.duration_days - 1);
    cursor = addDaysISO(end, 1);
    return { ...v, start_date: start, end_date: end };
  });
}

function pushHistory(state: ItineraryState, newVisits: RegionVisit[]): Partial<ItineraryState> {
  // Snapshot the POST-mUTATION visits so the history invariant
  // `history[historyIndex] === currentVisits` holds. (Fixes P0-1)
  const newHistory = state.history.slice(0, state.historyIndex + 1);
  newHistory.push([...newVisits]);
  const trimmed = newHistory.slice(-50);
  return {
    history: trimmed,
    historyIndex: trimmed.length - 1,
  };
}

/** Greedy hill-climb for auto-order when N > 6 (exact permutation is O(N!)). */
function greedyHillClimb(
  visits: RegionVisit[],
  tripStartDate: string,
  settings: UserSettings,
  scoreKey: (s: ReturnType<typeof computeScoreNow>) => number,
): RegionVisit[] {
  let best = [...visits];
  let bestScore = scoreKey(computeScoreNow(rebuildDates(best, tripStartDate), tripStartDate, settings));
  // 25 Fisher-Yates shuffles + keep best (fixes P1-7 biased shuffle)
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = fisherYates(best);
    const s = scoreKey(computeScoreNow(rebuildDates(candidate, tripStartDate), tripStartDate, settings));
    if (s > bestScore) {
      bestScore = s;
      best = candidate;
    }
  }
  return best;
}

function fisherYates<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const useItineraryStore = create<ItineraryState>()(
  persist(
    (set, get) => ({
      tripStartDate: "2027-02-20",
      visits: [],
      history: [[]],
      historyIndex: 0,
      settings: DEFAULTS,

      setStartDate: (iso) => {
        set({ tripStartDate: iso });
        const rebuilt = rebuildDates(get().visits, iso);
        set({ visits: rebuilt });
        useScoreStore.getState().recompute(rebuilt, iso, get().settings);
      },

      addVisit: (regionId, durationDays) => {
        const state = get();
        const duration = durationDays ?? 7;
        const newVisit: RegionVisit = {
          visit_id: uuidv4(),
          region_id: regionId,
          start_date: "",
          end_date: "",
          duration_days: duration,
          gap_days_before: 0,
          is_transit: false,
          is_manual_override: false,
        };
        const visits = [...state.visits, newVisit];
        const rebuilt = rebuildDates(visits, state.tripStartDate);
        set({ visits: rebuilt, ...pushHistory(state, rebuilt) });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
      },

      insertVisitAtIndex: (regionId, index, durationDays) => {
        const state = get();
        const duration = durationDays ?? 7;
        const newVisit: RegionVisit = {
          visit_id: uuidv4(),
          region_id: regionId,
          start_date: "",
          end_date: "",
          duration_days: duration,
          gap_days_before: 0,
          is_transit: false,
          is_manual_override: false,
        };
        const visits = [...state.visits];
        const clampedIndex = Math.max(0, Math.min(index, visits.length));
        visits.splice(clampedIndex, 0, newVisit);
        const rebuilt = rebuildDates(visits, state.tripStartDate);
        set({ visits: rebuilt, ...pushHistory(state, rebuilt) });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
      },

      removeVisit: (visitId) => {
        const state = get();
        const visits = state.visits.filter((v) => v.visit_id !== visitId);
        const rebuilt = rebuildDates(visits, state.tripStartDate);
        set({ visits: rebuilt, ...pushHistory(state, rebuilt) });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
      },

      reorderVisits: (from, to) => {
        const state = get();
        const visits = [...state.visits];
        if (from < 0 || from >= visits.length || to < 0 || to >= visits.length) return;
        const [moved] = visits.splice(from, 1);
        visits.splice(to, 0, moved);
        const rebuilt = rebuildDates(visits, state.tripStartDate);
        set({ visits: rebuilt, ...pushHistory(state, rebuilt) });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
      },

      moveVisit: (visitId, direction) => {
        const state = get();
        const idx = state.visits.findIndex((v) => v.visit_id === visitId);
        if (idx < 0) return;
        const target = direction === "up" ? idx - 1 : idx + 1;
        if (target < 0 || target >= state.visits.length) return;
        get().reorderVisits(idx, target);
      },

      setVisitDuration: (visitId, days) => {
        const state = get();
        // Guard against NaN / non-finite values — Math.max(1, NaN) === NaN,
        // which would corrupt the visit and propagate to scoring/date math.
        const safeDays = Number.isFinite(days) ? Math.max(1, Math.round(days)) : 1;
        const visits = state.visits.map((v) =>
          v.visit_id === visitId ? { ...v, duration_days: safeDays } : v,
        );
        const rebuilt = rebuildDates(visits, state.tripStartDate);
        set({ visits: rebuilt, ...pushHistory(state, rebuilt) });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
      },

      setVisitGap: (visitId, days) => {
        const state = get();
        // Guard against NaN / non-finite values — Math.max(0, NaN) === NaN.
        const safeGap = Number.isFinite(days) ? Math.max(0, Math.round(days)) : 0;
        const visits = state.visits.map((v) =>
          v.visit_id === visitId ? { ...v, gap_days_before: safeGap } : v,
        );
        const rebuilt = rebuildDates(visits, state.tripStartDate);
        set({ visits: rebuilt, ...pushHistory(state, rebuilt) });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
      },

      setVisitOrder: (newOrder) => {
        const state = get();
        const rebuilt = rebuildDates(newOrder, state.tripStartDate);
        set({ visits: rebuilt, ...pushHistory(state, rebuilt) });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
      },

      duplicateVisit: (visitId) => {
        const state = get();
        const idx = state.visits.findIndex((v) => v.visit_id === visitId);
        if (idx < 0) return;
        const original = state.visits[idx];
        const copy: RegionVisit = {
          ...original,
          visit_id: uuidv4(),
          start_date: "",
          end_date: "",
        };
        const visits = [...state.visits];
        visits.splice(idx + 1, 0, copy);
        const rebuilt = rebuildDates(visits, state.tripStartDate);
        set({ visits: rebuilt, ...pushHistory(state, rebuilt) });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
      },

      clearItinerary: () => {
        // Push current visits to history first so a mistaken Clear is undoable (P2-11)
        const state = get();
        const rebuilt = rebuildDates([], state.tripStartDate);
        set({ visits: [], ...pushHistory(state, rebuilt) });
        useScoreStore.getState().recompute([], get().tripStartDate, get().settings);
      },

      loadItinerary: (visits, startDate) => {
        // P0-5/B21 fix: push the loaded visits onto the existing history
        // instead of replacing it, so undo can go back to the pre-load state.
        const rebuilt = rebuildDates(visits, startDate);
        set((state) => {
          const newHistory = state.history.slice(0, state.historyIndex + 1);
          newHistory.push([...rebuilt]);
          const trimmed = newHistory.slice(-50);
          return {
            tripStartDate: startDate,
            visits: rebuilt,
            history: trimmed,
            historyIndex: trimmed.length - 1,
          };
        });
        useScoreStore.getState().recompute(rebuilt, startDate, get().settings);
      },

      autoOrderByGeography: () => {
        const state = get();
        if (state.visits.length < 2) return;
        // Nearest-neighbour heuristic starting from first visit
        const remaining = [...state.visits];
        const ordered: RegionVisit[] = [remaining.shift()!];
        while (remaining.length > 0) {
          const last = ordered[ordered.length - 1];
          const lastRegion = REGIONS[last.region_id];
          let bestIdx = 0;
          let bestDist = Infinity;
          for (let i = 0; i < remaining.length; i++) {
            const r = REGIONS[remaining[i].region_id];
            if (!r || !lastRegion) continue;
            const d = Math.hypot(r.lat - lastRegion.lat, r.lng - lastRegion.lng);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          }
          ordered.push(remaining.splice(bestIdx, 1)[0]);
        }
        get().setVisitOrder(ordered);
      },

      autoOrderByWeather: () => {
        const state = get();
        if (state.visits.length < 2) return;
        const visits = state.visits;
        let best = visits;
        if (visits.length <= 6) {
          let bestScore = -1;
          const perms = permutations(visits);
          for (const p of perms) {
            const rebuilt = rebuildDates(p, state.tripStartDate);
            const s = computeScoreNow(rebuilt, state.tripStartDate, state.settings);
            if (s.weather > bestScore) {
              bestScore = s.weather;
              best = p;
            }
          }
        } else {
          // Greedy hill-climb for large N (P1-7)
          best = greedyHillClimb(visits, state.tripStartDate, state.settings, (s) => s.weather);
        }
        get().setVisitOrder(best);
      },

      autoOrderByFestival: () => {
        const state = get();
        if (state.visits.length < 2) return;
        const visits = state.visits;
        let best = visits;
        if (visits.length <= 6) {
          let bestScore = -1;
          const perms = permutations(visits);
          for (const p of perms) {
            const rebuilt = rebuildDates(p, state.tripStartDate);
            const s = computeScoreNow(rebuilt, state.tripStartDate, state.settings);
            if (s.festival > bestScore) {
              bestScore = s.festival;
              best = p;
            }
          }
        } else {
          // Greedy hill-climb for large N (P1-7)
          best = greedyHillClimb(visits, state.tripStartDate, state.settings, (s) => s.festival);
        }
        get().setVisitOrder(best);
      },

      reverseOrder: () => {
        const state = get();
        get().setVisitOrder([...state.visits].reverse());
      },

      setSettings: (s) => {
        const newSettings = { ...get().settings, ...s };
        set({ settings: newSettings });
        useScoreStore.getState().recompute(get().visits, get().tripStartDate, newSettings);
      },

      setWeights: (w) => {
        const newSettings = { ...get().settings, weights: { ...get().settings.weights, ...w } };
        set({ settings: newSettings });
        useScoreStore.getState().recompute(get().visits, get().tripStartDate, newSettings);
      },

      setActivityInterests: (a) => {
        const newSettings = {
          ...get().settings,
          activity_interests: { ...get().settings.activity_interests, ...a },
        };
        set({ settings: newSettings });
        useScoreStore.getState().recompute(get().visits, get().tripStartDate, newSettings);
      },

      undo: () => {
        const state = get();
        if (state.historyIndex <= 0) return;
        const newIndex = state.historyIndex - 1;
        const restored = state.history[newIndex] || [];
        const rebuilt = rebuildDates(restored, state.tripStartDate);
        set({ visits: rebuilt, historyIndex: newIndex });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
        // Toast feedback for undo
        if (typeof window !== "undefined") {
          import("sonner").then(({ toast }) => toast.info("Undo", { description: `${rebuilt.length} stop${rebuilt.length !== 1 ? "s" : ""} restored` }));
        }
      },

      redo: () => {
        const state = get();
        if (state.historyIndex >= state.history.length - 1) return;
        const newIndex = state.historyIndex + 1;
        const restored = state.history[newIndex] || [];
        const rebuilt = rebuildDates(restored, state.tripStartDate);
        set({ visits: rebuilt, historyIndex: newIndex });
        useScoreStore.getState().recompute(rebuilt, state.tripStartDate, state.settings);
        // Toast feedback for redo
        if (typeof window !== "undefined") {
          import("sonner").then(({ toast }) => toast.info("Redo", { description: `${rebuilt.length} stop${rebuilt.length !== 1 ? "s" : ""} restored` }));
        }
      },
    }),
    {
      name: "abp-itinerary-v4",
      version: 2,
      partialize: (s) => ({
        tripStartDate: s.tripStartDate,
        visits: s.visits,
        settings: s.settings,
        // Persist history + historyIndex so undo/redo survives page reloads.
        // Without this, a reload resets history to [[]] and the loaded visits
        // can't be restored via undo after the next mutation.
        history: s.history,
        historyIndex: s.historyIndex,
      }),
    },
  ),
);

function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr];
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const p of permutations(rest)) {
      result.push([arr[i], ...p]);
    }
  }
  return result;
}
