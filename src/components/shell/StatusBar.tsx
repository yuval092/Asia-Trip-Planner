"use client";

import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";
import { useUIStore } from "@/stores/uiStore";
import { formatCost } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import { AlertTriangle, Ban, Keyboard } from "lucide-react";

export function StatusBar() {
  const visits = useItineraryStore((s) => s.visits);
  const result = useScoreStore((s) => s.result);
  const setView = useUIStore((s) => s.setView);
  const activeView = useUIStore((s) => s.activeView);

  const totalDays = visits.reduce((s, v) => s + v.duration_days + v.gap_days_before, 0);
  const totalCost = result.auxiliary.total_estimated_cost_usd;
  const countries = new Set(
    visits.map((v) => v.region_id.split("-")[0]),
  ).size;
  const blockCount = result.blockViolations.length;
  const warnCount = result.warnings.length;
  const score = Math.round(result.total * 100);

  const scoreColor =
    score >= 75 ? "text-emerald-600 dark:text-emerald-400" : score >= 50 ? "text-amber-600 dark:text-amber-400" : "text-rose-600 dark:text-rose-400";

  return (
    <footer className="h-7 px-3 sm:px-4 flex items-center gap-3 border-t border-surface-3 bg-surface-0 text-[11px] text-text-tertiary shrink-0 overflow-x-auto">
      <button
        onClick={() => setView("score")}
        aria-label={`Score: ${score} out of 100`}
        className="flex items-center gap-1 hover:text-text-primary transition-colors shrink-0 font-medium"
      >
        <span className={cn("font-bold font-mono", scoreColor)}>{score}</span>
        <span className="text-text-muted">/100</span>
      </button>
      <Sep />
      <button
        onClick={() => setView("budget")}
        aria-label={`Total cost: ${formatCost(totalCost)}`}
        className="flex items-center gap-1 hover:text-text-primary transition-colors shrink-0"
      >
        💰 {formatCost(totalCost)}
      </button>
      <Sep />
      <button
        onClick={() => setView("itinerary")}
        aria-label={`Total days: ${totalDays}`}
        className="flex items-center gap-1 hover:text-text-primary transition-colors shrink-0"
      >
        📅 {totalDays}d
      </button>
      <Sep />
      <button
        onClick={() => setView("map")}
        aria-label={`Stops: ${visits.length} ${visits.length === 1 ? "stop" : "stops"}`}
        className="flex items-center gap-1 hover:text-text-primary transition-colors shrink-0"
      >
        📍 {visits.length} {visits.length === 1 ? "stop" : "stops"}
      </button>
      <Sep />
      <span className="shrink-0">🗺️ {countries} {countries === 1 ? "country" : "countries"}</span>
      {blockCount > 0 && (
        <>
          <Sep />
          <button
            onClick={() => setView("score")}
            aria-label={`${blockCount} blocking violations`}
            className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium shrink-0"
          >
            <Ban className="w-3 h-3" /> {blockCount} BLOCK
          </button>
        </>
      )}
      {warnCount > 0 && (
        <>
          <Sep />
          <button
            onClick={() => setView("score")}
            aria-label={`${warnCount} warnings`}
            className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium shrink-0"
          >
            <AlertTriangle className="w-3 h-3" /> {warnCount} warn
          </button>
        </>
      )}
      <div className="flex-1" />
      <button
        onClick={() => {
          // Trigger the global "?" shortcut by dispatching a keydown
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "?" }));
        }}
        className="hidden md:flex items-center gap-1.5 text-text-muted hover:text-text-primary transition-colors shrink-0"
        title="Press ? for keyboard shortcuts"
      >
        <Keyboard className="w-3 h-3" />
        <span>Press</span>
        <kbd className="px-1 py-0.5 text-[10px] font-mono font-semibold rounded border border-surface-3 bg-surface-1 text-text-secondary">?</kbd>
        <span>for shortcuts</span>
      </button>
      <span className="hidden md:block text-text-muted shrink-0">Asia Backpacker v6.0</span>
    </footer>
  );
}

function Sep() {
  return <span className="text-surface-3 shrink-0">·</span>;
}
