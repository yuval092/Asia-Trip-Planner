"use client";

import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { getEffectiveDataBundle, invalidateEffectiveData, computeTransportCostScore } from "@/lib/data/effective";
import { REGION_LIST, TRANSPORT_COSTS } from "@/lib/data";
import { formatCost, formatDuration } from "@/lib/utils/format";
import { JsonImportExport } from "./JsonImportExport";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import type { TransportCost } from "@/types";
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

/**
 * v6 TransportDataEditor — cost-based model.
 *
 * Shows a table of region pairs (from_region → to_region) with editable
 * cost_usd and duration_hours. The `score` field is auto-computed from the
 * formula  1 − clamp(cost/500,0,1)·0.7 − clamp(dur/48,0,1)·0.3  and cannot
 * be edited directly. The legacy `transport_type`/`comfort_score`/etc.
 * fields are no longer surfaced.
 */
export function TransportDataEditor() {
  const overrides = useDataOverridesStore((s) => s.transportCosts);
  const setTransportCostOverride = useDataOverridesStore((s) => s.setTransportCostOverride);
  const clearTransportCostOverride = useDataOverridesStore((s) => s.clearTransportCostOverride);
  const resetSource = useDataOverridesStore((s) => s.resetSource);
  const data = getEffectiveDataBundle();

  const [addOpen, setAddOpen] = useState(false);
  const [fFrom, setFFrom] = useState<string>(REGION_LIST[0].region_id);
  const [fTo, setFTo] = useState<string>(REGION_LIST[1]?.region_id ?? REGION_LIST[0].region_id);
  const [fDuration, setFDuration] = useState("8");
  const [fCost, setFCost] = useState("20");
  const [fNotes, setFNotes] = useState("User-added transport cost");

  function resetForm() {
    setFFrom(REGION_LIST[0].region_id);
    setFTo(REGION_LIST[1]?.region_id ?? REGION_LIST[0].region_id);
    setFDuration("8");
    setFCost("20");
    setFNotes("User-added transport cost");
  }

  function handleAdd() {
    if (!REGION_LIST.some((r) => r.region_id === fFrom)) {
      toast.error(`Invalid from_region: ${fFrom}`);
      return;
    }
    if (!REGION_LIST.some((r) => r.region_id === fTo)) {
      toast.error(`Invalid to_region: ${fTo}`);
      return;
    }
    if (fFrom === fTo) {
      toast.error("from_region and to_region must be different");
      return;
    }
    const duration = Number(fDuration);
    const cost = Number(fCost);
    if (!Number.isFinite(duration) || duration <= 0) {
      toast.error("Duration must be a positive number");
      return;
    }
    if (duration > 48) {
      toast.error("Duration must be ≤ 48 hours (use a chained route for longer hops)");
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      toast.error("Cost must be a non-negative number");
      return;
    }
    setTransportCostOverride(fFrom, fTo, {
      cost_usd: cost,
      duration_hours: duration,
      notes: fNotes.trim() || "User-added transport cost",
    });
    invalidateEffectiveData();
    toast.success(`Added transport cost: ${fFrom} → ${fTo} (${formatCost(cost)}, ${formatDuration(duration)})`);
    setAddOpen(false);
    resetForm();
  }

  const sortedCosts = [...data.transportCosts].sort((a, b) => {
    if (a.from_region !== b.from_region) return a.from_region.localeCompare(b.from_region);
    return a.to_region.localeCompare(b.to_region);
  });

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-text-secondary">
            {data.transportCosts.length} cost-based transport pairs between regions.
            <span className="ml-2 text-xs text-text-tertiary">
              score = 1 − clamp(cost/500,0,1)·0.7 − clamp(dur/48,0,1)·0.3
            </span>
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}>+ Add Pair</Button>
            <JsonImportExport
              data={data.transportCosts}
              onImport={(records) => {
                records.forEach((r: any) => {
                  if (r.from_region && r.to_region) {
                    setTransportCostOverride(r.from_region, r.to_region, r);
                  }
                });
                invalidateEffectiveData();
              }}
              onReset={() => { if (confirm("Reset all transport cost overrides?")) { resetSource("transportCosts"); invalidateEffectiveData(); } }}
              exportFilename="transport-costs.json"
              label="transport costs"
            />
          </div>
        </div>

        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-surface-3 bg-surface-1">
                <th className="px-3 py-2 text-left text-text-tertiary">Pair</th>
                <th className="px-3 py-2 text-right text-text-tertiary">Cost (USD)</th>
                <th className="px-3 py-2 text-right text-text-tertiary">Duration (h)</th>
                <th className="px-3 py-2 text-center text-text-tertiary">Score</th>
                <th className="px-3 py-2 text-left text-text-tertiary">Notes</th>
                <th className="px-3 py-2 text-center text-text-tertiary"></th>
              </tr>
            </thead>
            <tbody>
              {sortedCosts.map((t) => {
                const key = `${t.from_region}__${t.to_region}`;
                const modified = !!overrides[key];
                const isAdded = !TRANSPORT_COSTS.some(
                  (x) => x.from_region === t.from_region && x.to_region === t.to_region,
                );
                return (
                  <tr
                    key={key}
                    className={cn(
                      "border-b border-surface-3",
                      isAdded && "bg-emerald-50/50 dark:bg-emerald-950/20",
                      !isAdded && modified && "bg-amber-50/50 dark:bg-amber-950/20",
                    )}
                  >
                    <td className="px-3 py-2">
                      <div className="font-mono text-text-primary">{t.from_region} → {t.to_region}</div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-text-primary">
                      <input
                        type="number"
                        value={t.cost_usd}
                        onChange={(e) => setTransportCostOverride(t.from_region, t.to_region, { cost_usd: Number(e.target.value) })}
                        className="w-20 text-right font-mono text-xs border border-surface-3 rounded px-1 py-0.5 bg-surface-0 text-text-primary"
                      />
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-text-primary">
                      <input
                        type="number"
                        step={0.5}
                        min={0.5}
                        max={48}
                        value={t.duration_hours}
                        onChange={(e) => setTransportCostOverride(t.from_region, t.to_region, { duration_hours: Number(e.target.value) })}
                        className="w-16 text-right font-mono text-xs border border-surface-3 rounded px-1 py-0.5 bg-surface-0 text-text-primary"
                      />
                    </td>
                    <td className="px-3 py-2 text-center font-mono text-text-secondary">
                      <span title="Auto-computed from cost + duration">
                        {Math.round(t.score * 100)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-left text-text-tertiary max-w-xs truncate" title={t.notes}>
                      {t.notes}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {modified && (
                        <button
                          onClick={() => { clearTransportCostOverride(t.from_region, t.to_region); invalidateEffectiveData(); }}
                          className="text-text-muted hover:text-rose-600 text-xs"
                        >
                          revert
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Pair dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Transport Cost Pair</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="tc-from">From Region</Label>
                <Select value={fFrom} onValueChange={setFFrom}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-60">
                    {REGION_LIST.map((r) => (
                      <SelectItem key={r.region_id} value={r.region_id}>
                        {r.region_id} · {r.region_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="tc-to">To Region</Label>
                <Select value={fTo} onValueChange={setFTo}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-60">
                    {REGION_LIST.map((r) => (
                      <SelectItem key={r.region_id} value={r.region_id}>
                        {r.region_id} · {r.region_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="tc-cost">Cost (USD)</Label>
                <Input id="tc-cost" type="number" min={0} value={fCost} onChange={(e) => setFCost(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="tc-dur">Duration (hours, ≤ 48)</Label>
                <Input id="tc-dur" type="number" min={0.5} max={48} step={0.5} value={fDuration} onChange={(e) => setFDuration(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <Label>Auto-computed Score</Label>
              <div className="mt-1 font-mono text-sm text-text-primary">
                {Math.round(computeTransportCostScore(Number(fCost) || 0, Number(fDuration) || 0) * 100)}
                <span className="ml-2 text-xs text-text-tertiary">/ 100</span>
              </div>
            </div>
            <div>
              <Label htmlFor="tc-notes">Notes</Label>
              <Input id="tc-notes" value={fNotes} onChange={(e) => setFNotes(e.target.value)} className="mt-1" />
            </div>
            <p className="text-xs text-text-tertiary">
              The score is auto-computed from cost + duration. A→B and B→A are independent.
              For longer hops (over 48h), define an intermediate stop — the scoring engine
              will automatically chain A→C→B and sum the costs.
            </p>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleAdd} className="brand-gradient text-white border-0">Add Pair</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
