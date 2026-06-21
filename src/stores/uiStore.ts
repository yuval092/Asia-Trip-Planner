"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ViewMode, RegionId, AppView, TileLayerKey, SavedItinerary, MapMode } from "@/types";
import { REGION_LIST } from "@/lib/data/regions";

// ───────────────────────────────────────────────────────────────────────────
// UI Store v5.0 — owns sidebar navigation, map viewport, overlays, modals,
// hidden regions, and map mode (planning vs itinerary).
// ───────────────────────────────────────────────────────────────────────────

interface UIState {
  // v2 view mode (kept for legacy Weather/Transport/Budget sub-views)
  viewMode: ViewMode;
  // v3+ active sidebar view
  activeView: AppView;
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  commandPaletteOpen: boolean;

  selectedRegionId: RegionId | null;
  isSettingsOpen: boolean;
  isRegionDetailOpen: boolean;
  regionPanelOpen: boolean; // inline slide-in panel (v3)

  // Map overlays
  showWeatherOverlay: boolean;
  showFestivalMarkers: boolean; // retained for API compat; map no longer renders festival stars
  showTransportLayer: boolean;
  tileLayer: TileLayerKey;
  legendCollapsed: boolean;

  // v5.0 — Map mode: "planning" shows all regions equally; "itinerary"
  // focuses on the current route with numbered pins and route lines.
  mapMode: MapMode;

  // v5.0 — Hidden regions: excluded from the map (faded), the optimizer,
  // and can't be added to the itinerary.
  hiddenRegions: Set<RegionId>;

  // v5.0 — Flag indicating whether the hidden_by_default seed has been
  // applied. False on first load (defaults haven't been seeded yet), true
  // after `initHiddenDefaults()` runs. Used to prevent re-seeding defaults
  // on every reload (which would override user un-hides).
  hiddenDefaultsApplied: boolean;

  // Map viewport
  mapCenter: { lat: number; lng: number };
  mapZoom: number;

  // Optimizer
  isOptimizing: boolean;
  optimizeProgress: number;
  optimizeBestScore: number;

  // Comparison
  compareMode: boolean;
  savedItineraries: SavedItinerary[];

  // Actions
  setViewMode: (mode: ViewMode) => void;
  setView: (view: AppView) => void;
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;

  selectRegion: (id: RegionId | null) => void;
  openSettings: () => void;
  closeSettings: () => void;
  openRegionDetail: (id: RegionId) => void;
  closeRegionDetail: () => void;
  openRegionPanel: (id: RegionId) => void;
  closeRegionPanel: () => void;

  toggleWeatherOverlay: () => void;
  toggleFestivalMarkers: () => void; // retained for API compat
  toggleTransportLayer: () => void;
  setTileLayer: (layer: TileLayerKey) => void;
  toggleLegend: () => void;

  // v5.0 — Map mode
  setMapMode: (mode: MapMode) => void;
  toggleMapMode: () => void;

  // v5.0 — Hidden regions
  toggleRegionHidden: (id: RegionId) => void;
  setHiddenRegions: (ids: RegionId[]) => void;
  clearHiddenRegions: () => void;
  isRegionHidden: (id: RegionId) => boolean;

  // v5.0 — Seed hidden_by_default regions on first load (idempotent).
  initHiddenDefaults: () => void;

  setMapViewport: (center: { lat: number; lng: number }, zoom: number) => void;
  setOptimizing: (isOpt: boolean, progress?: number, bestScore?: number) => void;

  enterCompareMode: () => void;
  exitCompareMode: () => void;
  saveCurrentItinerary: (it: SavedItinerary) => void;
  removeSavedItinerary: (id: string) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      viewMode: "map",
      activeView: "map",
      sidebarCollapsed: false,
      mobileNavOpen: false,
      commandPaletteOpen: false,

      selectedRegionId: null,
      isSettingsOpen: false,
      isRegionDetailOpen: false,
      regionPanelOpen: false,

      showWeatherOverlay: true,
      showFestivalMarkers: true, // default kept for backward compatibility
      showTransportLayer: false,
      tileLayer: "light",
      legendCollapsed: false,

      mapMode: "planning",
      hiddenRegions: new Set<RegionId>(),
      hiddenDefaultsApplied: false,

      mapCenter: { lat: 22, lng: 100 },
      mapZoom: 4,

      isOptimizing: false,
      optimizeProgress: 0,
      optimizeBestScore: 0,

      compareMode: false,
      savedItineraries: [],

      setViewMode: (mode) => set({ viewMode: mode }),
      setView: (view) => set({ activeView: view, mobileNavOpen: false }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
      setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

      selectRegion: (id) => set({ selectedRegionId: id }),
      openSettings: () => set({ isSettingsOpen: true }),
      closeSettings: () => set({ isSettingsOpen: false }),
      openRegionDetail: (id) => set({ isRegionDetailOpen: true, selectedRegionId: id, activeView: "region-detail" }),
      closeRegionDetail: () => set({ isRegionDetailOpen: false }),
      openRegionPanel: (id) => set({ regionPanelOpen: true, selectedRegionId: id }),
      closeRegionPanel: () => set({ regionPanelOpen: false }),

      toggleWeatherOverlay: () => set((s) => ({ showWeatherOverlay: !s.showWeatherOverlay })),
      toggleFestivalMarkers: () => set((s) => ({ showFestivalMarkers: !s.showFestivalMarkers })),
      toggleTransportLayer: () => set((s) => ({ showTransportLayer: !s.showTransportLayer })),
      setTileLayer: (layer) => set({ tileLayer: layer }),
      toggleLegend: () => set((s) => ({ legendCollapsed: !s.legendCollapsed })),

      setMapMode: (mode) => set({ mapMode: mode }),
      toggleMapMode: () => set((s) => ({ mapMode: s.mapMode === "planning" ? "itinerary" : "planning" })),

      toggleRegionHidden: (id) =>
        set((s) => {
          const next = new Set(s.hiddenRegions);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return { hiddenRegions: next };
        }),
      setHiddenRegions: (ids) => set({ hiddenRegions: new Set(ids) }),
      clearHiddenRegions: () => set({ hiddenRegions: new Set() }),
      isRegionHidden: (id) => get().hiddenRegions.has(id),

      // v5.0 — Seed `hidden_by_default` regions into hiddenRegions on first
      // load. Idempotent: once `hiddenDefaultsApplied` is true, this is a
      // no-op, so the user's manual un-hides are preserved across reloads.
      // Existing hidden entries (e.g. restored from persistence) are kept.
      initHiddenDefaults: () =>
        set((s) => {
          if (s.hiddenDefaultsApplied) return s;
          const defaults = REGION_LIST.filter((r) => r.hidden_by_default).map((r) => r.region_id);
          const next = new Set(s.hiddenRegions);
          for (const id of defaults) next.add(id);
          return { hiddenRegions: next, hiddenDefaultsApplied: true };
        }),

      setMapViewport: (center, zoom) => set({ mapCenter: center, mapZoom: zoom }),
      setOptimizing: (isOpt, progress = 0, bestScore = 0) =>
        set({ isOptimizing: isOpt, optimizeProgress: progress, optimizeBestScore: bestScore }),

      enterCompareMode: () => set({ compareMode: true }),
      exitCompareMode: () => set({ compareMode: false }),
      saveCurrentItinerary: (it) =>
        set((s) => ({
          savedItineraries: [...s.savedItineraries.filter((x) => x.id !== it.id), it].slice(-10),
        })),
      removeSavedItinerary: (id) =>
        set((s) => ({ savedItineraries: s.savedItineraries.filter((x) => x.id !== id) })),
    }),
    {
      name: "abp-ui-v5",
      partialize: (s) => ({
        activeView: s.activeView,
        sidebarCollapsed: s.sidebarCollapsed,
        showWeatherOverlay: s.showWeatherOverlay,
        showFestivalMarkers: s.showFestivalMarkers,
        showTransportLayer: s.showTransportLayer,
        tileLayer: s.tileLayer,
        legendCollapsed: s.legendCollapsed,
        mapMode: s.mapMode,
        hiddenRegions: Array.from(s.hiddenRegions), // Sets aren't JSON-serializable
        hiddenDefaultsApplied: s.hiddenDefaultsApplied,
        savedItineraries: s.savedItineraries,
      }),
      merge: (persisted: any, current) => {
        // Rehydrate the Set from the persisted array
        const merged = { ...current, ...persisted };
        if (Array.isArray(persisted?.hiddenRegions)) {
          merged.hiddenRegions = new Set(persisted.hiddenRegions);
        }
        return merged;
      },
    },
  ),
);
