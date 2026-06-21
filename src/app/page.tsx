"use client";

import { useEffect, Suspense, lazy } from "react";
import { Sidebar } from "@/components/shell/Sidebar";
import { TopBar } from "@/components/shell/TopBar";
import { StatusBar } from "@/components/shell/StatusBar";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { ErrorBoundary } from "@/components/shell/ErrorBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";
import { useUIStore } from "@/stores/uiStore";
import { toast } from "sonner";
import { resolveShareLink } from "@/lib/api";
import type { RegionVisit, UserSettings } from "@/types";

// Lazy-load heavy views for smaller initial bundle
const MapView = lazy(() => import("@/components/views/MapView").then((m) => ({ default: m.MapView })));
const ItineraryView = lazy(() => import("@/components/views/ItineraryView").then((m) => ({ default: m.ItineraryView })));
const ScoreView = lazy(() => import("@/components/views/ScoreView").then((m) => ({ default: m.ScoreView })));
const WeatherView = lazy(() => import("@/components/views/WeatherView").then((m) => ({ default: m.WeatherView })));
const TransportView = lazy(() => import("@/components/views/TransportView").then((m) => ({ default: m.TransportView })));
const BudgetView = lazy(() => import("@/components/views/BudgetView").then((m) => ({ default: m.BudgetView })));
// task7 — unified Analysis view (renders Score/Weather/Transport/Budget as sub-sections)
const AnalysisView = lazy(() => import("@/components/views/AnalysisView").then((m) => ({ default: m.AnalysisView })));
const SettingsView = lazy(() => import("@/components/views/SettingsView").then((m) => ({ default: m.SettingsView })));
const OptimizeView = lazy(() => import("@/components/views/OptimizeView").then((m) => ({ default: m.OptimizeView })));
const ExamplesView = lazy(() => import("@/components/views/ExamplesView").then((m) => ({ default: m.ExamplesView })));
const CompareView = lazy(() => import("@/components/views/CompareView").then((m) => ({ default: m.CompareView })));
const DocsView = lazy(() => import("@/components/views/DocsView").then((m) => ({ default: m.DocsView })));
const AIAssistantView = lazy(() => import("@/components/views/AIAssistantView").then((m) => ({ default: m.AIAssistantView })));
const RegionDetailView = lazy(() => import("@/components/views/RegionDetailView").then((m) => ({ default: m.RegionDetailView })));
const RegionsBrowserView = lazy(() => import("@/components/views/RegionsBrowserView").then((m) => ({ default: m.RegionsBrowserView })));
const HealthDataEditor = lazy(() => import("@/components/data/HealthDataEditor").then((m) => ({ default: m.HealthDataEditor })));
const RegionPanel = lazy(() => import("@/components/shell/RegionPanel").then((m) => ({ default: m.RegionPanel })));

// Data editors
const RegionsEditor = lazy(() => import("@/components/data/RegionsEditor").then((m) => ({ default: m.RegionsEditor })));
const WeatherDataEditor = lazy(() => import("@/components/data/WeatherDataEditor").then((m) => ({ default: m.WeatherDataEditor })));
const TransportDataEditor = lazy(() => import("@/components/data/TransportDataEditor").then((m) => ({ default: m.TransportDataEditor })));
const FestivalsEditor = lazy(() => import("@/components/data/FestivalsEditor").then((m) => ({ default: m.FestivalsEditor })));
const CostsEditor = lazy(() => import("@/components/data/CostsEditor").then((m) => ({ default: m.CostsEditor })));
const VisasEditor = lazy(() => import("@/components/data/VisasEditor").then((m) => ({ default: m.VisasEditor })));
const ActivitiesEditor = lazy(() => import("@/components/data/ActivitiesEditor").then((m) => ({ default: m.ActivitiesEditor })));
const SocialEditor = lazy(() => import("@/components/data/SocialEditor").then((m) => ({ default: m.SocialEditor })));

function ViewLoader() {
  // task4 — skeleton screen instead of a bare spinner. Mimics the typical
  // view layout (a hero card + a grid of smaller cards + a list) so the
  // transition into the real view feels less jarring. The pulse animation
  // is provided by the Skeleton component itself.
  return (
    <div
      className="h-full overflow-y-auto bg-app p-4 sm:p-6"
      role="status"
      aria-live="polite"
      aria-label="Loading view"
    >
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Hero card placeholder */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-6 space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-3 w-56" />
        </div>

        {/* Stat-card row placeholder */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-3 space-y-2">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-2 w-16" />
            </div>
          ))}
        </div>

        {/* List-style card placeholder */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4 space-y-3">
          <Skeleton className="h-4 w-32" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-2 w-1/2" />
              </div>
              <Skeleton className="h-6 w-16" />
            </div>
          ))}
        </div>

        <span className="sr-only">Loading…</span>
      </div>
    </div>
  );
}

function ActiveView() {
  const activeView = useUIStore((s) => s.activeView);
  return (
    <Suspense key={activeView} fallback={<ViewLoader />}>
      <div className="h-full">
          {activeView === "map" && <MapView />}
          {activeView === "itinerary" && <ItineraryView />}
          {/* task7 — Analysis view unifies Score/Weather/Transport/Budget behind a sub-sidebar */}
          {activeView === "analysis" && <AnalysisView />}
          {/* Keep the four individual views wired for backward compatibility
              (legacy deep links, tests, and any external setView calls). */}
          {activeView === "score" && <ScoreView />}
          {activeView === "weather" && <WeatherView />}
          {activeView === "transport" && <TransportView />}
          {activeView === "budget" && <BudgetView />}
          {activeView === "settings" && <SettingsView />}
          {activeView === "optimize" && <OptimizeView />}
          {activeView === "examples" && <ExamplesView />}
          {activeView === "compare" && <CompareView />}
          {activeView === "docs" && <DocsView />}
          {activeView === "ai-assistant" && <AIAssistantView />}
          {activeView === "region-detail" && <RegionDetailView />}
          {activeView === "regions-browser" && <RegionsBrowserView />}
          {activeView === "data-health" && <HealthDataEditor />}
          {activeView === "data-regions" && <RegionsEditor />}
          {activeView === "data-weather" && <WeatherDataEditor />}
          {activeView === "data-transport" && <TransportDataEditor />}
          {activeView === "data-festivals" && <FestivalsEditor />}
          {activeView === "data-costs" && <CostsEditor />}
          {activeView === "data-visas" && <VisasEditor />}
          {activeView === "data-activities" && <ActivitiesEditor />}
          {activeView === "data-social" && <SocialEditor />}
      </div>
    </Suspense>
  );
}

export default function Home() {
  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const settings = useItineraryStore((s) => s.settings);
  const recompute = useScoreStore((s) => s.recompute);
  const regionPanelOpen = useUIStore((s) => s.regionPanelOpen);

  // Initial score compute on mount + recompute when visits/trip date change
  // (covers the zustand-persist hydration race: the persisted itinerary is
  // loaded after first render, so we must recompute when visits arrive).
  useEffect(() => {
    recompute(visits, tripStartDate, settings);
  }, [visits, tripStartDate, recompute]);

  // Preload the RegionPanel chunk so pin clicks are instant
  useEffect(() => {
    import("@/components/shell/RegionPanel");
  }, []);

  // v5.0 — Seed `hidden_by_default` regions into hiddenRegions on first load.
  // Idempotent: once `hiddenDefaultsApplied` is true (persisted), this is a
  // no-op, so user un-hides survive reloads. Runs after hydration.
  useEffect(() => {
    useUIStore.getState().initHiddenDefaults();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    function handler(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const isTyping = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;

      // bug-hunt-tests: normalise e.key to lowercase for letter shortcuts.
      // On Windows/Linux, Ctrl+Shift+Z produces e.key === "Z" (uppercase),
      // which the previous `e.key === "z"` check missed — so redo via
      // Ctrl+Shift+Z silently failed on Windows. Same for Shift+S vs "s".
      // Numbers and punctuation (?, 1-9) don't have case so toLowerCase is a no-op.
      const key = e.key.toLowerCase();

      // Undo/Redo (works everywhere except when typing)
      if ((e.metaKey || e.ctrlKey) && key === "z" && !e.shiftKey && !isTyping) {
        e.preventDefault();
        useItineraryStore.getState().undo();
      } else if ((e.metaKey || e.ctrlKey) && (key === "y" || (key === "z" && e.shiftKey)) && !isTyping) {
        e.preventDefault();
        useItineraryStore.getState().redo();
      }

      // Command palette
      if ((e.metaKey || e.ctrlKey) && key === "k") {
        e.preventDefault();
        useUIStore.getState().setCommandPaletteOpen(!useUIStore.getState().commandPaletteOpen);
        return;
      }

      if (isTyping) return;

      // View shortcuts (1-9). task7: "3" now opens Analysis (📈) which
      // subsumes Score/Weather/Transport/Budget behind a sub-sidebar.
      const viewMap: Record<string, string> = {
        "1": "map", "2": "itinerary", "3": "analysis", "4": "optimize",
        "5": "examples", "6": "compare", "7": "settings", "8": "ai-assistant", "9": "docs",
      };
      if (viewMap[key]) {
        useUIStore.getState().setView(viewMap[key] as any);
      }
      // bug-hunt-tests: accept both "s" and "S" (Shift+S) for consistency
      // with the "m"/"M" check below.
      if (key === "s") useUIStore.getState().setView("settings");
      if (key === "m") {
        const store = useUIStore.getState();
        if (store.activeView === "map") {
          store.toggleMapMode();
        }
      }
      if (e.key === "?") {
        toast.info("Keyboard shortcuts", {
          description: "⌘K Command palette · 1-9 Views · ⌘Z Undo · ⌘Y Redo · S Settings · M Toggle map mode",
          duration: 5000,
        });
      }
    }
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Restore from URL hash on mount (share via URL) and on hashchange
  // so that navigating to a shared URL while the app is open also loads it.
  useEffect(() => {
    if (typeof window === "undefined") return;
    function loadFromHash() {
      const hash = window.location.hash.slice(1);
      if (!hash) return;
      try {
        const decoded = JSON.parse(atob(hash));
        if (decoded.visits && decoded.tripStartDate) {
          useItineraryStore.getState().loadItinerary(decoded.visits, decoded.tripStartDate);
          if (decoded.settings) useItineraryStore.getState().setSettings(decoded.settings);
          toast.success("Loaded shared itinerary from URL");
        }
      } catch {
        // invalid hash, ignore
      }
    }
    // Initial restore on mount
    loadFromHash();
    // P3-24: also listen for hash changes (e.g. user pastes a shared URL)
    window.addEventListener("hashchange", loadFromHash);
    return () => window.removeEventListener("hashchange", loadFromHash);
  }, []);

  // v4.0 Pillar 2: resolve `?share=CODE` to a cloud-saved trip (read-only).
  // Runs once on mount. Strips the param after loading so a refresh doesn't
  // re-fetch the (possibly stale) share copy.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const shareCode = params.get("share");
    if (!shareCode) return;

    let cancelled = false;
    (async () => {
      const toastId = toast.loading("Loading shared itinerary…");
      try {
        const resolved = await resolveShareLink(shareCode);
        if (cancelled) return;
        const { trip } = resolved;
        // Normalize cloud visits into the RegionVisit shape (drop order_idx/id).
        const visits: RegionVisit[] = (trip.visits ?? []).map((v) => ({
          visit_id: v.visit_id ?? v.id,
          region_id: v.region_id,
          start_date: v.start_date,
          end_date: v.end_date,
          duration_days: v.duration_days,
          gap_days_before: v.gap_days_before,
          is_transit: v.is_transit,
          is_manual_override: false,
        }));
        useItineraryStore.getState().loadItinerary(visits, trip.startDate);
        if (trip.settings && typeof trip.settings === "object") {
          useItineraryStore.getState().setSettings(trip.settings as Partial<UserSettings>);
        }
        toast.success("Loaded shared itinerary", {
          id: toastId,
          description: trip.name ? `"${trip.name}" (read-only)` : "Read-only shared itinerary",
        });
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        toast.error("Failed to load shared itinerary", { id: toastId, description: msg });
      } finally {
        // Strip the share param so refreshes don't re-trigger.
        if (!cancelled) {
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete("share");
            window.history.replaceState({}, "", url.toString());
          } catch {
            // ignore
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-app">
      {/* Accessibility: skip to main content */}
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[9999] focus:px-4 focus:py-2 focus:bg-surface-0 focus:text-text-primary focus:rounded-lg focus:shadow-lg focus:border focus:border-surface-3">
        Skip to main content
      </a>
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <main id="main-content" className="flex-1 overflow-hidden min-h-0 flex">
          <div className="flex-1 min-w-0 overflow-hidden">
            <ErrorBoundary>
              <ActiveView />
            </ErrorBoundary>
          </div>
          {regionPanelOpen && (
            <Suspense fallback={<div className="w-[360px] shrink-0 bg-surface-0 border-l border-surface-3" />}>
              <RegionPanel />
            </Suspense>
          )}
        </main>
        <StatusBar />
      </div>
      <CommandPalette />
    </div>
  );
}
