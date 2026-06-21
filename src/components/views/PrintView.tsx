"use client";

import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { countryFlag, formatCost } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Printer, ArrowLeft } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function PrintView() {
  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const result = useScoreStore((s) => s.result);
  const setView = useUIStore((s) => s.setView);
  const data = getEffectiveDataBundle();

  const totalDays = visits.reduce((s, v) => s + v.duration_days + v.gap_days_before, 0);
  const countries = new Set(visits.map((v) => v.region_id.split("-")[0])).size;

  function handlePrint() {
    window.print();
  }

  if (visits.length === 0) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <p className="text-text-secondary mb-4">Add regions to your itinerary to print a summary.</p>
          <Button onClick={() => setView("examples")} className="brand-gradient text-white border-0">Load Example</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6 print:bg-white print:p-8">
      <div className="max-w-3xl mx-auto space-y-4 print:space-y-2">
        {/* Non-print header */}
        <div className="flex items-center justify-between print:hidden">
          <Button variant="ghost" size="sm" onClick={() => setView("itinerary")}>
            <ArrowLeft className="w-4 h-4 mr-1" /> Back
          </Button>
          <Button onClick={handlePrint} className="brand-gradient text-white border-0">
            <Printer className="w-4 h-4 mr-1.5" /> Print
          </Button>
        </div>

        {/* Print header */}
        <div className="border-b-2 border-rose-500 pb-3">
          <h1 className="text-2xl font-bold font-heading text-text-primary print:text-black">
            🌏 Asia Backpacking Itinerary
          </h1>
          <p className="text-sm text-text-tertiary print:text-gray-600">
            {visits.length} stops · {totalDays} days · {countries} countries · Starting {tripStartDate}
          </p>
        </div>

        {/* Score summary */}
        <div className="flex items-center gap-4 p-3 bg-surface-0 rounded-xl border border-surface-3 print:border print:border-gray-300">
          <div className="text-3xl font-bold font-heading text-rose-600 print:text-black">
            {Math.round(result.total * 100)}<span className="text-sm text-text-tertiary">/100</span>
          </div>
          <div className="flex-1 grid grid-cols-3 gap-2 text-xs">
            {Object.entries({
              Weather: result.weather, Transport: result.transport, Cost: result.cost,
              Social: result.social, Activity: result.activity, Diversity: result.diversity,
              Risk: result.risk, Festival: result.festival, Visa: result.visa,
            }).map(([key, val]) => (
              <div key={key} className="flex items-center gap-1">
                <span className="text-text-tertiary print:text-gray-500">{key}:</span>
                <span className="font-mono font-semibold text-text-primary print:text-black">{Math.round(val * 100)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Itinerary table */}
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b-2 border-surface-3 print:border-gray-400">
              <th className="text-left py-2 px-2 text-text-tertiary print:text-gray-600">#</th>
              <th className="text-left py-2 px-2 text-text-tertiary print:text-gray-600">Region</th>
              <th className="text-left py-2 px-2 text-text-tertiary print:text-gray-600">Dates</th>
              <th className="text-right py-2 px-2 text-text-tertiary print:text-gray-600">Days</th>
              <th className="text-right py-2 px-2 text-text-tertiary print:text-gray-600">Est. Cost</th>
            </tr>
          </thead>
          <tbody>
            {visits.map((v, i) => {
              const region = data.regions[v.region_id];
              if (!region) return null;
              const cost = ((region.daily_budget_usd[0] + region.daily_budget_usd[1]) / 2) * v.duration_days;
              const startDate = v.start_date ? new Date(v.start_date + "T00:00:00") : null;
              const dateStr = startDate
                ? `${MONTHS[startDate.getMonth()]} ${startDate.getDate()}`
                : "—";
              return (
                <tr key={v.visit_id} className="border-b border-surface-3 print:border-gray-200">
                  <td className="py-2 px-2 text-text-tertiary font-mono print:text-gray-500">{i + 1}</td>
                  <td className="py-2 px-2">
                    <span className="font-semibold text-text-primary print:text-black">
                      {region.emoji} {region.region_name}
                    </span>
                    <span className="text-xs text-text-tertiary print:text-gray-500 ml-1">
                      {countryFlag(region.country_code)}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-text-secondary print:text-gray-700">{dateStr}</td>
                  <td className="py-2 px-2 text-right font-mono text-text-primary print:text-black">{v.duration_days}d</td>
                  <td className="py-2 px-2 text-right font-mono text-text-primary print:text-black">{formatCost(cost)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-surface-3 print:border-gray-400 font-semibold">
              <td colSpan={3} className="py-2 px-2 text-text-primary print:text-black">Total</td>
              <td className="py-2 px-2 text-right font-mono text-text-primary print:text-black">{totalDays}d</td>
              <td className="py-2 px-2 text-right font-mono text-text-primary print:text-black">
                {formatCost(result.auxiliary.total_estimated_cost_usd)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Notes */}
        {result.blockViolations.length > 0 && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 print:border print:border-red-300">
            <div className="font-semibold text-rose-700 print:text-red-700 text-sm">⚠ Hard Constraint Violations</div>
            {result.blockViolations.map((v, i) => (
              <div key={i} className="text-xs text-rose-600 print:text-red-600 mt-1">{v.constraint_id}: {v.message}</div>
            ))}
          </div>
        )}

        {result.warnings.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 print:border print:border-amber-300">
            <div className="font-semibold text-amber-700 print:text-amber-700 text-sm">⚠ Warnings</div>
            {result.warnings.map((v, i) => (
              <div key={i} className="text-xs text-amber-600 print:text-amber-600 mt-1">{v.constraint_id}: {v.message}</div>
            ))}
          </div>
        )}

        <div className="text-center text-xs text-text-muted print:text-gray-400 pt-4">
          Generated by Asia Backpacking Trip Planner v6.0 · {new Date().toLocaleDateString()}
        </div>
      </div>
    </div>
  );
}
