"use client";

import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { getEffectiveDataBundle, invalidateEffectiveData } from "@/lib/data/effective";
import { REGION_LIST, ACTIVITY } from "@/lib/data";
import { ACTIVITY_KEYS } from "@/types";
import type { ActivityScoreRecord, ActivityKey, RegionId } from "@/types";
import { countryFlag } from "@/lib/utils/format";
import { JsonImportExport } from "./JsonImportExport";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";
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
import {
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, Radar,
} from "recharts";

export function ActivitiesEditor() {
  const overrides = useDataOverridesStore((s) => s.activity);
  const setActivityOverride = useDataOverridesStore((s) => s.setActivityOverride);
  const clearActivityOverride = useDataOverridesStore((s) => s.clearActivityOverride);
  const resetSource = useDataOverridesStore((s) => s.resetSource);
  const data = getEffectiveDataBundle();
  const [selected, setSelected] = useState<string>(REGION_LIST[0].region_id);

  const activity = data.activity[selected];
  const radarData = activity
    ? ACTIVITY_KEYS.map((k) => ({ subject: k.slice(0, 4), full: k, value: Math.round((activity[k] ?? 0) * 100) }))
    : [];

  // task2-data-entry: "+ Add Activities" dialog state — region picker + 12 sliders
  const [addOpen, setAddOpen] = useState(false);
  const [fRegionId, setFRegionId] = useState<string>(REGION_LIST[0].region_id);
  const [fScores, setFScores] = useState<Record<ActivityKey, number>>(() => {
    const init = {} as Record<ActivityKey, number>;
    for (const k of ACTIVITY_KEYS) init[k] = 0.5;
    return init;
  });

  function resetForm() {
    setFRegionId(REGION_LIST[0].region_id);
    const init = {} as Record<ActivityKey, number>;
    for (const k of ACTIVITY_KEYS) init[k] = 0.5;
    setFScores(init);
  }

  function handleAddActivities() {
    if (!REGION_LIST.some((r) => r.region_id === fRegionId)) {
      toast.error(`Invalid region_id: ${fRegionId}`);
      return;
    }
    // Build a full ActivityScoreRecord (all 12 keys)
    const newRecord: ActivityScoreRecord = {} as ActivityScoreRecord;
    for (const k of ACTIVITY_KEYS) {
      const v = fScores[k];
      if (!Number.isFinite(v) || v < 0 || v > 1) {
        toast.error(`Score for ${k} must be between 0 and 1`);
        return;
      }
      newRecord[k] = v;
    }
    setActivityOverride(fRegionId as RegionId, newRecord);
    invalidateEffectiveData();
    toast.success(`Added activity record for ${fRegionId}`);
    setAddOpen(false);
    resetForm();
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-text-secondary">12-dimensional activity scores per region (0–100).</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}>+ Add Activities</Button>
            <JsonImportExport
              data={Object.entries(data.activity).map(([id, v]) => ({ region_id: id, ...v }))}
              onImport={(records) => {
                records.forEach((r: any) => { if (r.region_id) { const { region_id, ...patch } = r; setActivityOverride(region_id, patch); } });
                invalidateEffectiveData();
              }}
              onReset={() => { if (confirm("Reset all activity overrides?")) { resetSource("activity"); invalidateEffectiveData(); } }}
              exportFilename="activities.json"
              label="activities"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Region selector */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-3 max-h-[500px] overflow-y-auto">
            {REGION_LIST.map((r) => (
              <button
                key={r.region_id}
                onClick={() => setSelected(r.region_id)}
                className={cn(
                  "w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors mb-0.5",
                  selected === r.region_id ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold" : "hover:bg-surface-2 text-text-secondary",
                )}
              >
                <span>{countryFlag(r.country_code)}</span>
                <span className="truncate">{r.region_name}</span>
                {overrides[r.region_id] && <span className="text-amber-500 ml-auto">🟠</span>}
              </button>
            ))}
            {/* task2-data-entry: list newly-added activity records for regions not in REGION_LIST */}
            {Object.keys(overrides)
              .filter((id) => !REGION_LIST.some((r) => r.region_id === id) && !ACTIVITY[id])
              .map((id) => (
                <button
                  key={id}
                  onClick={() => setSelected(id)}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors mb-0.5",
                    selected === id ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold" : "hover:bg-surface-2 text-text-secondary",
                  )}
                >
                  <span className="truncate font-mono">{id}</span>
                  <span className="text-emerald-500 ml-auto">🟢</span>
                </button>
              ))}
          </div>

          {/* Editor */}
          <div className="lg:col-span-2 bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4 space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-lg">{countryFlag(REGION_LIST.find((r) => r.region_id === selected)?.country_code || "")}</span>
              <h3 className="font-heading font-bold text-text-primary">{REGION_LIST.find((r) => r.region_id === selected)?.region_name ?? selected}</h3>
            </div>

            {activity && (
              <>
                <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData}>
                      <PolarGrid stroke="var(--surface-3)" />
                      <PolarAngleAxis dataKey="subject" tick={{ fontSize: 9, fill: "var(--text-tertiary)" }} />
                      <Radar dataKey="value" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.3} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {ACTIVITY_KEYS.map((key) => (
                    <div key={key} className="flex items-center gap-2">
                      <label className="text-xs text-text-secondary capitalize w-20">{key}</label>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={activity[key] ?? 0}
                        onChange={(e) => setActivityOverride(selected, { [key]: Number(e.target.value) })}
                        className="flex-1 accent-rose-500"
                      />
                      <span className="font-mono text-xs text-text-primary w-8 text-right">{Math.round((activity[key] ?? 0) * 100)}</span>
                    </div>
                  ))}
                </div>

                {overrides[selected] && (
                  <button onClick={() => { clearActivityOverride(selected); invalidateEffectiveData(); }} className="text-xs text-rose-600 hover:underline">
                    Revert this region
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* task2-data-entry: Add Activities dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Activity Scores</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label htmlFor="a-region">Region</Label>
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
            <div className="space-y-3 pt-2">
              {ACTIVITY_KEYS.map((key) => (
                <div key={key}>
                  <div className="flex items-center justify-between mb-1">
                    <Label className="capitalize">{key}</Label>
                    <span className="font-mono text-xs text-text-primary">{Math.round(fScores[key] * 100)}</span>
                  </div>
                  <Slider
                    min={0}
                    max={1}
                    step={0.05}
                    value={[fScores[key]]}
                    onValueChange={(v) => setFScores((prev) => ({ ...prev, [key]: v[0] }))}
                  />
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleAddActivities} className="brand-gradient text-white border-0">Add Activities</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
