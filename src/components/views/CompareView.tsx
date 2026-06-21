"use client";

import { useItineraryStore } from "@/stores/itineraryStore";
import { useUIStore } from "@/stores/uiStore";
import { useScoreStore } from "@/stores/scoreStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { findTransportCost } from "@/lib/engine/scoring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Save, Trash2, ArrowRight } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import { toast } from "sonner";
import { useState } from "react";

export function CompareView() {
  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  // v8 (task10-visas) — prefer the primary passport (passports[0]) when
  // computing visa cost in the compare table; fall back to the legacy
  // passport_nationality field for older persisted settings.
  const passportNationality = useItineraryStore(
    (s) => s.settings.passports?.[0] || s.settings.passport_nationality,
  );
  const savedItineraries = useUIStore((s) => s.savedItineraries);
  const saveCurrentItinerary = useUIStore((s) => s.saveCurrentItinerary);
  const removeSavedItinerary = useUIStore((s) => s.removeSavedItinerary);
  const loadItinerary = useItineraryStore((s) => s.loadItinerary);
  const setView = useUIStore((s) => s.setView);

  const result = useScoreStore((s) => s.result);
  const data = getEffectiveDataBundle();

  // 5.1 — replace prompt() with a Dialog containing a text input
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveName, setSaveName] = useState("");

  function openSaveDialog() {
    if (visits.length === 0) {
      toast.error("Nothing to save");
      return;
    }
    setSaveName(`Trip ${savedItineraries.length + 1}`);
    setSaveDialogOpen(true);
  }

  function confirmSave() {
    const name = saveName.trim();
    if (!name) {
      toast.error("Name required");
      return;
    }
    saveCurrentItinerary({
      id: uuidv4(),
      name,
      score: result.total,
      visits: [...visits],
      trip_start_date: tripStartDate,
      saved_at: new Date().toISOString(),
      emoji: "⭐",
      tags: ["saved"],
    });
    toast.success(`Saved "${name}"`);
    setSaveDialogOpen(false);
    setSaveName("");
  }

  function loadSaved(it: typeof savedItineraries[0]) {
    loadItinerary(it.visits, it.trip_start_date); // P1-4: loadItinerary already triggers recompute
    toast.success(`Loaded "${it.name}"`);
    setView("map");
  }

  const allToCompare = [
    { id: "current", name: "Current", emoji: "📌", score: result.total, visits, trip_start_date: tripStartDate, saved_at: "", builtin: true },
    ...savedItineraries,
  ];

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-heading text-xl font-bold text-text-primary">Compare Itineraries</h2>
            <p className="text-sm text-text-secondary">Save and compare up to 10 itineraries side-by-side.</p>
          </div>
          <Button onClick={openSaveDialog} disabled={visits.length === 0} className="brand-gradient text-white border-0">
            <Save className="w-4 h-4 mr-2" /> Save Current
          </Button>
        </div>

        {allToCompare.length === 1 ? (
          // 5.5 — clearer call-to-action empty state
          <div className="text-center py-16 px-4">
            <div className="text-5xl mb-4">⚖️</div>
            <h3 className="font-heading text-lg font-bold text-text-primary mb-1">
              No saved itineraries yet
            </h3>
            <p className="text-sm text-text-secondary mb-6 max-w-md mx-auto">
              Save your current itinerary to compare it against alternative routes.
              You can save up to 10 versions and see score, cost, and duration side-by-side.
            </p>
            <Button
              onClick={openSaveDialog}
              disabled={visits.length === 0}
              className="brand-gradient text-white border-0"
            >
              <Save className="w-4 h-4 mr-2" />
              {visits.length === 0 ? "Add regions first to save" : "Save Current Itinerary"}
            </Button>
            {visits.length === 0 && (
              <div className="mt-4">
                <Button variant="outline" size="sm" onClick={() => setView("map")}>
                  📍 Open Map to add regions
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                {/* P2-50 sticky header — comment kept OUTSIDE <tr> to avoid
                    "whitespace text nodes cannot be a child of <tr>" hydration error. */}
                <tr className="border-b border-surface-3 bg-surface-1 sticky top-0 z-10">
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-text-tertiary sticky left-0 bg-surface-1 z-10 min-w-[120px]">Metric</th>
                  {allToCompare.map((it) => (
                    <th key={it.id} className="px-4 py-3 text-center text-[11px] font-bold text-text-tertiary min-w-[120px]">
                      <div className="flex items-center justify-center gap-1">
                        <span>{it.emoji || "📍"}</span>
                        <span className="truncate max-w-[100px]">{it.name}</span>
                      </div>
                      {!it.builtin && (
                        <button onClick={() => removeSavedItinerary(it.id)} className="text-text-muted hover:text-rose-600 mt-1">
                          <Trash2 className="w-3 h-3 inline" />
                        </button>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <CompareRow label="Score" values={allToCompare.map((it) => `${Math.round(it.score * 100)}/100`)} direction="desc" />
                <CompareRow label="Stops" values={allToCompare.map((it) => String(it.visits.length))} direction="neutral" />
                <CompareRow label="Countries" values={allToCompare.map((it) => String(new Set(it.visits.map((v) => v.region_id.split("-")[0])).size))} direction="neutral" />
                <CompareRow label="Total days" values={allToCompare.map((it) => String(it.visits.reduce((s, v) => s + v.duration_days + v.gap_days_before, 0)))} direction="asc" />
                <CompareRow label="Start date" values={allToCompare.map((it) => it.trip_start_date)} direction="neutral" />
                {/* P1-7/B10: Add Cost column — compute total estimated cost per itinerary.
                    Uses the same formula as the scoring engine (computeAuxiliary):
                    dorm + food + activities per region + inter-region transport + visa. */}
                <CompareRow label="Est. cost" values={allToCompare.map((it) => {
                  let cost = 0;
                  for (const v of it.visits) {
                    const c = data.costs[v.region_id];
                    if (c) {
                      cost += ((c.dorm_usd[0] + c.dorm_usd[1]) / 2) * v.duration_days;
                      cost += ((c.food_usd[0] + c.food_usd[1]) / 2) * v.duration_days;
                      cost += ((c.activities_usd[0] + c.activities_usd[1]) / 2) * v.duration_days;
                    }
                  }
                  // Inter-region transport (supports chaining via findTransportCost)
                  for (let i = 0; i < it.visits.length - 1; i++) {
                    const tc = findTransportCost(data, it.visits[i].region_id, it.visits[i + 1].region_id);
                    if (tc) cost += tc.cost_usd;
                  }
                  // Visa cost — sum of fees per unique country
                  const seenCountries = new Set<string>();
                  for (const v of it.visits) {
                    const r = data.regions[v.region_id];
                    if (!r || seenCountries.has(r.country_code)) continue;
                    seenCountries.add(r.country_code);
                    const visa = data.visas.find(
                      (x) => x.country_code === r.country_code && x.passport_nationality === passportNationality,
                    );
                    cost += visa?.fee_usd ?? 0;
                  }
                  return `$${Math.round(cost).toLocaleString()}`;
                })} direction="asc" />
                <tr className="border-b border-surface-3">
                  <td className="px-4 py-3 text-text-tertiary text-xs font-medium sticky left-0 bg-surface-0 z-10">Load</td>
                  {allToCompare.map((it) => (
                    <td key={it.id} className="px-4 py-3 text-center">
                      {it.builtin ? (
                        <span className="text-xs text-text-muted">current</span>
                      ) : (
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => loadSaved(it)}>
                          <ArrowRight className="w-3 h-3 mr-1" /> Load
                        </Button>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5.1 — Save Current dialog (replaces browser prompt) */}
      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save current itinerary</DialogTitle>
            <DialogDescription>
              Give this version a name so you can find it later in the compare table.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">
              Name
            </label>
            <Input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="e.g. Annapurna + Bali loop"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  confirmSave();
                }
              }}
            />
            <p className="text-[11px] text-text-muted">
              Current score: {Math.round(result.total * 100)}/100 · {visits.length} stops
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={confirmSave} className="brand-gradient text-white border-0" disabled={!saveName.trim()}>
              <Save className="w-3.5 h-3.5 mr-1.5" /> Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CompareRow({ label, values, direction = "neutral" }: { label: string; values: string[]; direction?: "asc" | "desc" | "neutral" }) {
  // P0-6: "best" is direction-dependent. desc = higher is better (Score),
  // asc = lower is better (Total days), neutral = no highlight (Stops, etc.)
  // Strip ALL non-digit chars so formatted numbers like "$1,234" parse to 1234
  // (not 1, which the previous /(\d+)/ regex did — breaking the highlight).
  const numeric = values.map((v) => {
    const digits = v.replace(/[^\d]/g, "");
    return digits === "" ? NaN : Number(digits);
  });
  const isNumeric = numeric.every((n) => !isNaN(n));
  const best = isNumeric && direction !== "neutral"
    ? (direction === "desc" ? Math.max(...numeric) : Math.min(...numeric))
    : null;
  return (
    <tr className="border-b border-surface-3">
      <td className="px-4 py-3 text-text-tertiary text-xs font-medium sticky left-0 bg-surface-0 z-10">{label}</td>
      {values.map((v, i) => (
        <td key={i} className="px-4 py-3 text-center font-mono text-sm">
          <span className={isNumeric && best !== null && numeric[i] === best ? "text-emerald-600 font-bold" : "text-text-primary"}>{v}</span>
        </td>
      ))}
    </tr>
  );
}
