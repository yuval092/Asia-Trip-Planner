"use client";

import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { getEffectiveDataBundle, invalidateEffectiveData } from "@/lib/data/effective";
import { REGION_LIST, COSTS } from "@/lib/data";
import { countryFlag, formatCost } from "@/lib/utils/format";
import { JsonImportExport } from "./JsonImportExport";
import { cn } from "@/lib/utils";
import { toast } from "sonner"; // P1-15
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CostRecord, RegionId } from "@/types";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function CostsEditor() {
  const overrides = useDataOverridesStore((s) => s.costs);
  const setCostOverride = useDataOverridesStore((s) => s.setCostOverride);
  const clearCostOverride = useDataOverridesStore((s) => s.clearCostOverride);
  const resetSource = useDataOverridesStore((s) => s.resetSource);
  const data = getEffectiveDataBundle();

  const FIELDS: Array<{ key: keyof CostRecord; label: string; readOnly?: boolean }> = [
    { key: "dorm_usd", label: "Dorm" },
    { key: "food_usd", label: "Food" },
    { key: "local_transport_usd", label: "Transport" },
    { key: "activities_usd", label: "Activities" },
    { key: "daily_total_usd", label: "Daily Total", readOnly: true }, // P1-15: auto-computed
  ];

  // task2-data-entry: "+ Add Cost" dialog state
  const [addOpen, setAddOpen] = useState(false);
  const [fRegionId, setFRegionId] = useState<string>(REGION_LIST[0].region_id);
  const [fDormMin, setFDormMin] = useState("8");
  const [fDormMax, setFDormMax] = useState("15");
  const [fFoodMin, setFFoodMin] = useState("8");
  const [fFoodMax, setFFoodMax] = useState("15");
  const [fTransMin, setFTransMin] = useState("5");
  const [fTransMax, setFTransMax] = useState("10");
  const [fActMin, setFActMin] = useState("15");
  const [fActMax, setFActMax] = useState("30");

  function resetForm() {
    setFRegionId(REGION_LIST[0].region_id);
    setFDormMin("8"); setFDormMax("15");
    setFFoodMin("8"); setFFoodMax("15");
    setFTransMin("5"); setFTransMax("10");
    setFActMin("15"); setFActMax("30");
  }

  function handleAddCost() {
    if (!REGION_LIST.some((r) => r.region_id === fRegionId)) {
      toast.error(`Invalid region_id: ${fRegionId}`);
      return;
    }
    const dormMin = Number(fDormMin), dormMax = Number(fDormMax);
    const foodMin = Number(fFoodMin), foodMax = Number(fFoodMax);
    const transMin = Number(fTransMin), transMax = Number(fTransMax);
    const actMin = Number(fActMin), actMax = Number(fActMax);
    const ranges: Array<[string, number, number]> = [
      ["Dorm", dormMin, dormMax],
      ["Food", foodMin, foodMax],
      ["Transport", transMin, transMax],
      ["Activities", actMin, actMax],
    ];
    for (const [label, mn, mx] of ranges) {
      if (!Number.isFinite(mn) || mn < 0) { toast.error(`${label} min must be a non-negative number`); return; }
      if (!Number.isFinite(mx) || mx < 0) { toast.error(`${label} max must be a non-negative number`); return; }
      if (mn > mx) { toast.error(`${label} min cannot exceed max`); return; }
    }
    const dailyTotal: [number, number] = [
      dormMin + foodMin + transMin + actMin,
      dormMax + foodMax + transMax + actMax,
    ];
    const newCost: CostRecord = {
      region_id: fRegionId as RegionId,
      dorm_usd: [dormMin, dormMax],
      food_usd: [foodMin, foodMax],
      local_transport_usd: [transMin, transMax],
      activities_usd: [actMin, actMax],
      daily_total_usd: dailyTotal,
    };
    setCostOverride(fRegionId as RegionId, newCost);
    invalidateEffectiveData();
    toast.success(`Added cost record for ${fRegionId} (daily total ${Math.round(dailyTotal[0])}–${Math.round(dailyTotal[1])} USD)`);
    setAddOpen(false);
    resetForm();
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-text-secondary">Per-region daily cost breakdown (USD ranges: [min, max]).</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}>+ Add Cost</Button>
            <JsonImportExport
              data={Object.values(data.costs)}
              onImport={(records) => {
                records.forEach((r: Partial<CostRecord> & { region_id?: RegionId }) => {
                  if (r.region_id) { const { region_id, ...patch } = r; setCostOverride(region_id, patch); }
                });
                invalidateEffectiveData();
              }}
              onReset={() => { if (confirm("Reset all cost overrides?")) { resetSource("costs"); invalidateEffectiveData(); } }}
              exportFilename="costs.json"
              label="costs"
            />
          </div>
        </div>

        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-surface-3 bg-surface-1">
                <th className="px-3 py-2 text-left text-text-tertiary sticky left-0 bg-surface-1">Region</th>
                {FIELDS.map((f) => <th key={String(f.key)} className="px-3 py-2 text-center text-text-tertiary min-w-[90px]">{f.label}</th>)}
                <th className="px-3 py-2 text-center text-text-tertiary"></th>
              </tr>
            </thead>
            <tbody>
              {REGION_LIST.map((r) => {
                const cost = data.costs[r.region_id];
                if (!cost) return null;
                const modified = !!overrides[r.region_id];
                return (
                  <tr key={r.region_id} className={cn("border-b border-surface-3", modified && "bg-amber-50/50 dark:bg-amber-950/20")}>
                    <td className="px-3 py-2 sticky left-0 bg-surface-0">
                      <span>{countryFlag(r.country_code)}</span>
                      <span className="text-text-primary ml-1">{r.region_name}</span>
                      {modified && <span className="text-amber-500 ml-1">🟠</span>}
                    </td>
                    {FIELDS.map((f) => {
                      const val = cost[f.key] as [number, number];
                      return (
                        <td key={String(f.key)} className="px-2 py-2 text-center">
                          {f.readOnly ? (
                            // P1-15: daily_total_usd is auto-computed and read-only
                            <div className="font-mono text-[10px] text-text-tertiary">
                              {Math.round(cost.daily_total_usd[0])}–{Math.round(cost.daily_total_usd[1])}
                            </div>
                          ) : (
                            <div className="flex items-center gap-0.5 justify-center">
                              <input
                                type="number"
                                value={val[0]}
                                onChange={(e) => {
                                  const newMin = Number(e.target.value);
                                  // P1-15: enforce min ≤ max
                                  if (newMin > val[1]) {
                                    toast.error("Min cannot exceed max");
                                    return;
                                  }
                                  const patch: Partial<CostRecord> = { [f.key]: [newMin, val[1]] } as any;
                                  // Auto-recompute daily_total_usd if a component changed
                                  if (f.key !== "daily_total_usd") {
                                    patch.daily_total_usd = [
                                      newMin + cost.food_usd[0] + cost.local_transport_usd[0] + cost.activities_usd[0],
                                      val[1] + cost.food_usd[1] + cost.local_transport_usd[1] + cost.activities_usd[1],
                                    ];
                                  }
                                  setCostOverride(r.region_id, patch);
                                }}
                                className="w-10 text-center font-mono text-[10px] border border-surface-3 rounded px-0.5 py-0.5 bg-surface-0 text-text-primary"
                                aria-label={`${f.label} min for ${r.region_name}`}
                              />
                              <span className="text-text-tertiary">–</span>
                              <input
                                type="number"
                                value={val[1]}
                                onChange={(e) => {
                                  const newMax = Number(e.target.value);
                                  // P1-15: enforce min ≤ max
                                  if (newMax < val[0]) {
                                    toast.error("Max cannot be below min");
                                    return;
                                  }
                                  const patch: Partial<CostRecord> = { [f.key]: [val[0], newMax] } as any;
                                  if (f.key !== "daily_total_usd") {
                                    patch.daily_total_usd = [
                                      val[0] + cost.food_usd[0] + cost.local_transport_usd[0] + cost.activities_usd[0],
                                      newMax + cost.food_usd[1] + cost.local_transport_usd[1] + cost.activities_usd[1],
                                    ];
                                  }
                                  setCostOverride(r.region_id, patch);
                                }}
                                className="w-10 text-center font-mono text-[10px] border border-surface-3 rounded px-0.5 py-0.5 bg-surface-0 text-text-primary"
                                aria-label={`${f.label} max for ${r.region_name}`}
                              />
                            </div>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-center">
                      {modified && <button onClick={() => { clearCostOverride(r.region_id); invalidateEffectiveData(); }} className="text-text-muted hover:text-rose-600 text-xs">revert</button>}
                    </td>
                  </tr>
                );
              })}
              {/* task2-data-entry: render cost records for newly-added regions (not in REGION_LIST) */}
              {Object.keys(overrides)
                .filter((id) => !REGION_LIST.some((r) => r.region_id === id) && !COSTS[id])
                .map((id) => {
                  const cost = data.costs[id];
                  if (!cost) return null;
                  return (
                    <tr key={id} className="border-b border-surface-3 bg-emerald-50/50 dark:bg-emerald-950/20">
                      <td className="px-3 py-2 sticky left-0 bg-surface-0">
                        <span className="text-text-primary ml-1">{id}</span>
                        <span className="text-emerald-500 ml-1">🟢</span>
                      </td>
                      {FIELDS.map((f) => {
                        const val = cost[f.key] as [number, number];
                        return (
                          <td key={String(f.key)} className="px-2 py-2 text-center font-mono text-[10px] text-text-tertiary">
                            {f.readOnly ? `${Math.round(val[0])}–${Math.round(val[1])}` : `${val[0]}–${val[1]}`}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-center">
                        <button onClick={() => { clearCostOverride(id as RegionId); invalidateEffectiveData(); }} className="text-text-muted hover:text-rose-600 text-xs">revert</button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {/* task2-data-entry: Add Cost dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Cost Record</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label htmlFor="c-region">Region</Label>
              <Select value={fRegionId} onValueChange={setFRegionId}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-60">
                  {REGION_LIST.map((r) => (
                    <SelectItem key={r.region_id} value={r.region_id}>
                      {countryFlag(r.country_code)} {r.region_name} ({r.region_id})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="c-dmin">Dorm USD (min)</Label>
                <Input id="c-dmin" type="number" min={0} value={fDormMin} onChange={(e) => setFDormMin(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="c-dmax">Dorm USD (max)</Label>
                <Input id="c-dmax" type="number" min={0} value={fDormMax} onChange={(e) => setFDormMax(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="c-fmin">Food USD (min)</Label>
                <Input id="c-fmin" type="number" min={0} value={fFoodMin} onChange={(e) => setFFoodMin(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="c-fmax">Food USD (max)</Label>
                <Input id="c-fmax" type="number" min={0} value={fFoodMax} onChange={(e) => setFFoodMax(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="c-tmin">Local Transport USD (min)</Label>
                <Input id="c-tmin" type="number" min={0} value={fTransMin} onChange={(e) => setFTransMin(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="c-tmax">Local Transport USD (max)</Label>
                <Input id="c-tmax" type="number" min={0} value={fTransMax} onChange={(e) => setFTransMax(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="c-amin">Activities USD (min)</Label>
                <Input id="c-amin" type="number" min={0} value={fActMin} onChange={(e) => setFActMin(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="c-amax">Activities USD (max)</Label>
                <Input id="c-amax" type="number" min={0} value={fActMax} onChange={(e) => setFActMax(e.target.value)} className="mt-1" />
              </div>
            </div>
            <p className="text-xs text-text-tertiary">
              daily_total_usd is auto-computed as the sum of all four component ranges.
            </p>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleAddCost} className="brand-gradient text-white border-0">Add Cost</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
