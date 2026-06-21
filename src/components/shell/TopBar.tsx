"use client";

import { useUIStore } from "@/stores/uiStore";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";
import { MobileMenuButton } from "./Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Undo2,
  Redo2,
  Download,
  Trash2,
  Zap,
  Plus,
  Map as MapIcon,
  Shuffle,
  ArrowDownUp,
  Layers,
  Sun,
  Cloud,
  Route,
  ChevronDown,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import type { AppView } from "@/types";
import { greedyLocalSearch } from "@/lib/engine/optimization/greedySearch";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { saveTripToCloud, exportICal } from "@/lib/api";

const VIEW_TITLES: Record<AppView, string> = {
  map: "Map",
  itinerary: "Itinerary",
  score: "Score Analysis",
  weather: "Weather",
  transport: "Transport",
  budget: "Budget",
  analysis: "Analysis",
  settings: "Settings",
  "data-regions": "Regions Data",
  "data-weather": "Weather Data",
  "data-transport": "Transport Routes Data",
  "data-festivals": "Festivals Data",
  "data-costs": "Costs Data",
  "data-visas": "Visas Data",
  "data-activities": "Activities Data",
  "data-social": "Social Data",
  optimize: "Optimizer",
  examples: "Example Itineraries",
  compare: "Compare Itineraries",
  docs: "Documentation",
  "ai-assistant": "AI Planning Assistant",
  "region-detail": "Region Details",
  "regions-browser": "Regions Browser",
  "data-health": "Health Data",
};

const VIEW_SUBTITLES: Record<AppView, string> = {
  map: "Interactive route map with custom tiles and overlays",
  itinerary: "Your trip timeline with duration and gap editing",
  score: "9-axis score breakdown with recommendations",
  weather: "Per-region, per-half-month weather heatmap",
  transport: "Leg-by-leg transport breakdown with alternatives",
  budget: "Cost breakdown by category and region",
  analysis: "Unified score, weather, transport & budget insights with smart suggestions",
  settings: "Weights, interests, constraints, and presets",
  "data-regions": "View and edit region master data",
  "data-weather": "Edit per-region weather scores (the headline feature)",
  "data-transport": "Edit transport connections between regions",
  "data-festivals": "Edit festival events",
  "data-costs": "Edit per-region daily cost breakdown",
  "data-visas": "Edit visa requirements per country",
  "data-activities": "Edit 12-dimensional activity scores",
  "data-social": "Edit social scene data",
  optimize: "Advanced optimization: Greedy, Simulated Annealing, Genetic Algorithm",
  examples: "15 curated example itineraries",
  compare: "Save and compare up to 10 itineraries side-by-side",
  docs: "User guide, developer guide, and data schemas",
  "ai-assistant": "Ask natural-language questions about your trip",
  "region-detail": "Complete data for the selected region",
  "regions-browser": "Browse all 57 regions across 15 countries",
  "data-health": "Edit health data per region",
};

function handleQuickOptimize() {
  const { visits, tripStartDate, settings } = useItineraryStore.getState();
  const { loadItinerary } = useItineraryStore.getState();
  if (visits.length < 2) {
    toast.error("Add at least 2 regions to optimize");
    return;
  }
  useUIStore.getState().setOptimizing(true, 0);
  setTimeout(() => {
    try {
      const data = getEffectiveDataBundle();
      const result = greedyLocalSearch(visits, tripStartDate, data, settings, 30);
      if (result.topVariants.length === 0) {
        toast.info("Already optimal!", {
          description: "No improvements found — your itinerary is locally optimal.",
        });
      } else {
        // loadItinerary already triggers scoreStore.recompute internally
        // (itineraryStore line 262), so we don't need a second recompute call.
        loadItinerary(result.bestVisits, tripStartDate);
        const best = result.topVariants[0];
        toast.success(`Optimized! Score: ${Math.round(best.score * 100)}/100`, {
          description: `${result.topVariants.length} improvement${result.topVariants.length > 1 ? "s" : ""} applied.`,
        });
      }
    } catch (err) {
      console.error(err);
      toast.error("Optimization failed");
    } finally {
      useUIStore.getState().setOptimizing(false, 100);
    }
  }, 50);
}

function handleExportJSON() {
  const { visits, tripStartDate, settings } = useItineraryStore.getState();
  const score = useScoreStore.getState().result;
  const data = {
    version: "4.0",
    tripStartDate,
    visits,
    settings,
    score,
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `asia-backpack-itinerary-${new Date().toISOString().split("T")[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast.success("Itinerary exported", { description: "JSON file downloaded." });
}

// iCal export: persist the trip to the cloud first (we need a stable id),
// then trigger the .ics download from /api/export/ical/:id.
async function handleExportICal() {
  const { visits, tripStartDate, settings } = useItineraryStore.getState();
  if (visits.length === 0) {
    toast.error("Add at least one region before exporting.");
    return;
  }
  const toastId = toast.loading("Saving trip to cloud for iCal export…");
  try {
    const trip = await saveTripToCloud(
      visits,
      tripStartDate,
      settings,
      `Itinerary ${new Date().toISOString().split("T")[0]}`,
    );
    toast.loading("Generating iCal file…", { id: toastId });
    await exportICal(trip.id);
    toast.success("iCal export ready", {
      id: toastId,
      description: "itinerary.ics downloaded.",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    toast.error("iCal export failed", { id: toastId, description: msg });
  }
}

function QuickActions({ view }: { view: AppView }) {
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const setStartDate = useItineraryStore((s) => s.setStartDate);
  const visits = useItineraryStore((s) => s.visits);
  const undo = useItineraryStore((s) => s.undo);
  const redo = useItineraryStore((s) => s.redo);
  const historyIndex = useItineraryStore((s) => s.historyIndex);
  const historyLength = useItineraryStore((s) => s.history.length);
  const clearItinerary = useItineraryStore((s) => s.clearItinerary);

  const showWeatherOverlay = useUIStore((s) => s.showWeatherOverlay);
  const showTransportLayer = useUIStore((s) => s.showTransportLayer);
  const toggleWeatherOverlay = useUIStore((s) => s.toggleWeatherOverlay);
  const toggleTransportLayer = useUIStore((s) => s.toggleTransportLayer);
  const setView = useUIStore((s) => s.setView);

  // 5.1 — replace clear button's confirm() with an AlertDialog
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  return (
    <div className="flex items-center gap-1.5 flex-wrap justify-end">
      {view === "map" && (
        <>
          <div className="flex items-center gap-1 shrink-0">
            <label className="text-[11px] text-text-tertiary font-medium whitespace-nowrap">Start:</label>
            <Input
              type="date"
              value={tripStartDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 w-[130px] text-xs shrink-0"
            />
          </div>
          <div className="h-5 w-px bg-surface-3 mx-1 hidden md:block shrink-0" />
          <OverlayToggle active={showWeatherOverlay} onClick={toggleWeatherOverlay} icon={<Cloud className="w-3.5 h-3.5" />} label="Weather" />
          <OverlayToggle active={showTransportLayer} onClick={toggleTransportLayer} icon={<Route className="w-3.5 h-3.5" />} label="Transport" />
        </>
      )}

      {view === "itinerary" && (
        <>
          <div className="flex items-center gap-1 shrink-0">
            <label className="text-[11px] text-text-tertiary font-medium whitespace-nowrap">Start:</label>
            <Input
              type="date"
              value={tripStartDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 w-[130px] text-xs shrink-0"
            />
          </div>
          <div className="h-5 w-px bg-surface-3 mx-1 hidden sm:block shrink-0" />
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setView("regions-browser")}>
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Region
          </Button>
        </>
      )}

      <div className="h-5 w-px bg-surface-3 mx-1 hidden sm:block shrink-0" />

      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={undo} disabled={historyIndex <= 0} title="Undo (Ctrl+Z)">
        <Undo2 className="w-4 h-4" />
      </Button>
      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={redo} disabled={historyIndex >= historyLength - 1} title="Redo (Ctrl+Y)">
        <Redo2 className="w-4 h-4" />
      </Button>

      {visits.length > 0 && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" title="Export itinerary">
                <Download className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={handleExportJSON}>
                <Download className="w-3.5 h-3.5 mr-2" /> Export JSON
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportICal}>
                <Calendar className="w-3.5 h-3.5 mr-2" /> Export iCal (.ics)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 hover:text-rose-600 shrink-0"
            onClick={() => setClearDialogOpen(true)}
            title="Clear itinerary"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </>
      )}

      <Button
        size="sm"
        className="h-8 px-3 brand-gradient text-white border-0 shadow-sm hover:opacity-90 shrink-0"
        onClick={handleQuickOptimize}
        disabled={visits.length < 2}
        title="Quick Optimize"
      >
        <Zap className="w-3.5 h-3.5 mr-1.5" />
        <span className="text-xs font-semibold hidden sm:inline">Optimize</span>
      </Button>

      {/* Clear itinerary confirmation dialog — rendered outside the flex
          container to avoid z-index conflicts with the Leaflet map (Task 8
          freeze fix). The AlertDialog uses a Radix portal so it renders at
          the document root, but keeping it out of the flex layout prevents
          layout thrash. */}
      <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <AlertDialogContent className="z-[9999]">
          <AlertDialogHeader>
            <AlertDialogTitle>Clear entire itinerary?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove all {visits.length} stops from your current itinerary. You can undo this with ⌘Z if you change your mind.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                clearItinerary();
                setClearDialogOpen(false);
              }}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function OverlayToggle({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-1 px-2 py-1 text-xs rounded-md transition-all font-medium ${
        active ? "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" : "bg-surface-2 text-text-tertiary hover:bg-surface-3"
      }`}
    >
      {icon}
      <span className="hidden md:inline">{label}</span>
    </button>
  );
}

export function TopBar() {
  const activeView = useUIStore((s) => s.activeView);
  const isOptimizing = useUIStore((s) => s.isOptimizing);

  return (
    <header className="h-14 px-3 sm:px-4 flex items-center gap-3 border-b border-surface-3 bg-surface-0 shrink-0 z-10">
      <MobileMenuButton />
      <div className="min-w-0 flex-1">
        <h1 className="font-heading font-bold text-text-primary text-base leading-tight truncate">
          {VIEW_TITLES[activeView]}
        </h1>
        <p className="text-[11px] text-text-tertiary leading-tight truncate hidden sm:block">
          {VIEW_SUBTITLES[activeView]}
        </p>
      </div>
      <QuickActions view={activeView} />
      {isOptimizing && (
        <div className="flex items-center gap-2 text-xs text-rose-600 font-medium">
          <div className="w-3 h-3 border-2 border-rose-200 border-t-rose-600 rounded-full animate-spin" />
          <span className="hidden sm:inline">Optimizing…</span>
        </div>
      )}
    </header>
  );
}
