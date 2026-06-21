"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  WeatherRecord,
  TravelRegion,
  TransportRoute,
  TransportCost,
  FestivalEvent,
  CostRecord,
  VisaRequirement,
  ActivityScoreRecord,
  SocialScoreRecord,
  RegionId,
} from "@/types";

// ───────────────────────────────────────────────────────────────────────────
// Data Overrides Store
// Holds user-supplied modifications to default data. Persisted to localStorage.
// The scoring engine reads the MERGED dataset (defaults + overrides).
// ───────────────────────────────────────────────────────────────────────────

export type WeatherOverrideKey = string; // `${region_id}-${month}-${half}`
/** v6: key for transport cost overrides: `${from_region}__${to_region}` */
export type TransportCostOverrideKey = string;

interface DataOverridesState {
  weather: Record<WeatherOverrideKey, WeatherRecord>;
  regions: Record<RegionId, Partial<TravelRegion>>;
  /** @deprecated v6 legacy transport routes. */
  transport: Record<string, Partial<TransportRoute>>;
  /** v6 cost-based transport overrides. */
  transportCosts: Record<TransportCostOverrideKey, Partial<TransportCost>>;
  festivals: Record<string, Partial<FestivalEvent>>;
  festivalAdded: FestivalEvent[];
  festivalRemoved: string[];
  costs: Record<RegionId, Partial<CostRecord>>;
  visas: Record<string, Partial<VisaRequirement>>;
  activity: Record<RegionId, Partial<ActivityScoreRecord>>;
  social: Record<RegionId, Partial<SocialScoreRecord>>;

  // Weather
  setWeatherOverride: (record: WeatherRecord) => void;
  clearWeatherOverride: (key: WeatherOverrideKey) => void;
  importWeatherDataset: (records: WeatherRecord[], mode: "merge" | "replace") => void;
  exportWeatherDataset: () => WeatherRecord[];

  // Regions
  setRegionOverride: (id: RegionId, patch: Partial<TravelRegion>) => void;
  clearRegionOverride: (id: RegionId) => void;

  // Transport (legacy)
  setTransportOverride: (id: string, patch: Partial<TransportRoute>) => void;
  clearTransportOverride: (id: string) => void;

  // Transport Costs (v6)
  setTransportCostOverride: (from: RegionId, to: RegionId, patch: Partial<TransportCost>) => void;
  clearTransportCostOverride: (from: RegionId, to: RegionId) => void;

  // Festivals
  setFestivalOverride: (id: string, patch: Partial<FestivalEvent>) => void;
  addFestival: (festival: FestivalEvent) => void;
  removeFestival: (id: string) => void;

  // Costs
  setCostOverride: (id: RegionId, patch: Partial<CostRecord>) => void;
  clearCostOverride: (id: RegionId) => void;

  // Visas
  setVisaOverride: (id: string, patch: Partial<VisaRequirement>) => void;
  clearVisaOverride: (id: string) => void; // P1-16

  // Activity
  setActivityOverride: (id: RegionId, patch: Partial<ActivityScoreRecord>) => void;
  clearActivityOverride: (id: RegionId) => void;

  // Social
  setSocialOverride: (id: RegionId, patch: Partial<SocialScoreRecord>) => void;
  clearSocialOverride: (id: RegionId) => void;

  resetAll: () => void;
  resetSource: (source: string) => void;
  hasAnyOverrides: () => boolean;
}

const emptyOverrides = {
  weather: {},
  regions: {},
  transport: {},
  transportCosts: {},
  festivals: {},
  festivalAdded: [],
  festivalRemoved: [],
  costs: {},
  visas: {},
  activity: {},
  social: {},
};

export const useDataOverridesStore = create<DataOverridesState>()(
  persist(
    (set, get) => ({
      ...emptyOverrides,

      setWeatherOverride: (record) => {
        const key = `${record.region_id}-${record.month}-${record.half}`;
        set((s) => ({ weather: { ...s.weather, [key]: record } }));
      },
      clearWeatherOverride: (key) =>
        set((s) => {
          const next = { ...s.weather };
          delete next[key];
          return { weather: next };
        }),
      importWeatherDataset: (records, mode) =>
        set((s) => {
          const next: Record<string, WeatherRecord> = mode === "replace" ? {} : { ...s.weather };
          for (const r of records) {
            const key = `${r.region_id}-${r.month}-${r.half}`;
            next[key] = r;
          }
          return { weather: next };
        }),
      exportWeatherDataset: () => Object.values(get().weather),

      setRegionOverride: (id, patch) =>
        set((s) => ({ regions: { ...s.regions, [id]: { ...s.regions[id], ...patch } } })),
      clearRegionOverride: (id) =>
        set((s) => {
          const next = { ...s.regions };
          delete next[id];
          return { regions: next };
        }),

      setTransportOverride: (id, patch) =>
        set((s) => ({ transport: { ...s.transport, [id]: { ...s.transport[id], ...patch } } })),
      clearTransportOverride: (id) =>
        set((s) => {
          const next = { ...s.transport };
          delete next[id];
          return { transport: next };
        }),

      // v6 — transport cost overrides keyed by `${from}__${to}`.
      setTransportCostOverride: (from, to, patch) =>
        set((s) => {
          const key = `${from}__${to}`;
          return {
            transportCosts: {
              ...s.transportCosts,
              [key]: { ...s.transportCosts[key], ...patch, from_region: from, to_region: to },
            },
          };
        }),
      clearTransportCostOverride: (from, to) =>
        set((s) => {
          const key = `${from}__${to}`;
          const next = { ...s.transportCosts };
          delete next[key];
          return { transportCosts: next };
        }),

      setFestivalOverride: (id, patch) =>
        set((s) => ({ festivals: { ...s.festivals, [id]: { ...s.festivals[id], ...patch } } })),
      addFestival: (festival) =>
        set((s) => ({ festivalAdded: [...s.festivalAdded, festival] })),
      removeFestival: (id) =>
        set((s) => ({ festivalRemoved: [...s.festivalRemoved, id] })),

      setCostOverride: (id, patch) =>
        set((s) => ({ costs: { ...s.costs, [id]: { ...s.costs[id], ...patch } } })),
      clearCostOverride: (id) =>
        set((s) => {
          const next = { ...s.costs };
          delete next[id];
          return { costs: next };
        }),

      setVisaOverride: (id, patch) =>
        set((s) => ({ visas: { ...s.visas, [id]: { ...s.visas[id], ...patch } } })),
      clearVisaOverride: (id) => // P1-16
        set((s) => {
          const next = { ...s.visas };
          delete next[id];
          return { visas: next };
        }),

      setActivityOverride: (id, patch) =>
        set((s) => ({ activity: { ...s.activity, [id]: { ...s.activity[id], ...patch } } })),
      clearActivityOverride: (id) =>
        set((s) => {
          const next = { ...s.activity };
          delete next[id];
          return { activity: next };
        }),

      setSocialOverride: (id, patch) =>
        set((s) => ({ social: { ...s.social, [id]: { ...s.social[id], ...patch } } })),
      clearSocialOverride: (id) =>
        set((s) => {
          const next = { ...s.social };
          delete next[id];
          return { social: next };
        }),

      resetAll: () => set({ ...emptyOverrides }),
      resetSource: (source) => {
        // P0-5: check the festivals special case FIRST, otherwise the generic
        // branch fires (festivals is a key in emptyOverrides) and the
        // festivalAdded/festivalRemoved arrays are never cleared.
        if (source === "festivals") {
          set({ festivals: {}, festivalAdded: [], festivalRemoved: [] });
          return;
        }
        if (source in emptyOverrides) {
          set({ [source]: emptyOverrides[source as keyof typeof emptyOverrides] } as Partial<DataOverridesState>);
        }
      },
      hasAnyOverrides: () => {
        const s = get();
        return (
          Object.keys(s.weather).length > 0 ||
          Object.keys(s.regions).length > 0 ||
          Object.keys(s.transport).length > 0 ||
          Object.keys(s.transportCosts).length > 0 ||
          Object.keys(s.festivals).length > 0 ||
          s.festivalAdded.length > 0 ||
          s.festivalRemoved.length > 0 ||
          Object.keys(s.costs).length > 0 ||
          Object.keys(s.visas).length > 0 ||
          Object.keys(s.activity).length > 0 ||
          Object.keys(s.social).length > 0
        );
      },
    }),
    {
      name: "abp-data-overrides-v3",
      version: 1,
    },
  ),
);
