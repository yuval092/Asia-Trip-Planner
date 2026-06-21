"use client";

import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { getEffectiveDataBundle, invalidateEffectiveData } from "@/lib/data/effective";
import { REGION_LIST, SOCIAL } from "@/lib/data";
import { countryFlag } from "@/lib/utils/format";
import { JsonImportExport } from "./JsonImportExport";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";
import type { SocialScoreRecord, RegionId } from "@/types";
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

const SLIDER_FIELDS = [
  { key: "social_score", label: "Social Score" },
  { key: "hostel_density", label: "Hostel Density" },
  { key: "solo_traveler_ratio", label: "Solo Traveler Ratio" },
  { key: "english_prevalence", label: "English Prevalence" },
  { key: "party_scene", label: "Party Scene" },
] as const;

export function SocialEditor() {
  const overrides = useDataOverridesStore((s) => s.social);
  const setSocialOverride = useDataOverridesStore((s) => s.setSocialOverride);
  const clearSocialOverride = useDataOverridesStore((s) => s.clearSocialOverride);
  const resetSource = useDataOverridesStore((s) => s.resetSource);
  const data = getEffectiveDataBundle();
  const [selected, setSelected] = useState<string>(REGION_LIST[0].region_id);

  const social = data.social[selected];

  const FIELDS: Array<{ key: keyof NonNullable<typeof social>; label: string; max: number; suffix?: string }> = [
    { key: "social_score", label: "Social Score", max: 1 },
    { key: "hostel_density", label: "Hostel Density", max: 1 },
    { key: "solo_traveler_ratio", label: "Solo Traveler Ratio", max: 1, suffix: "%" },
    { key: "english_prevalence", label: "English Prevalence", max: 1, suffix: "%" },
    { key: "party_scene", label: "Party Scene", max: 1 },
  ];

  // task2-data-entry: "+ Add Social" dialog state
  const [addOpen, setAddOpen] = useState(false);
  const [fRegionId, setFRegionId] = useState<string>(REGION_LIST[0].region_id);
  const [fSliders, setFSliders] = useState<Record<string, number>>({
    social_score: 0.7,
    hostel_density: 0.7,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.6,
    party_scene: 0.5,
  });
  const [fNat, setFNat] = useState("Western European, North American, Australian");
  const [fEvents, setFEvents] = useState("Weekly trivia, monthly pub crawls");

  function resetForm() {
    setFRegionId(REGION_LIST[0].region_id);
    setFSliders({
      social_score: 0.7,
      hostel_density: 0.7,
      solo_traveler_ratio: 0.5,
      english_prevalence: 0.6,
      party_scene: 0.5,
    });
    setFNat("Western European, North American, Australian");
    setFEvents("Weekly trivia, monthly pub crawls");
  }

  function handleAddSocial() {
    if (!REGION_LIST.some((r) => r.region_id === fRegionId)) {
      toast.error(`Invalid region_id: ${fRegionId}`);
      return;
    }
    for (const f of SLIDER_FIELDS) {
      const v = fSliders[f.key];
      if (!Number.isFinite(v) || v < 0 || v > 1) {
        toast.error(`${f.label} must be between 0 and 1`);
        return;
      }
    }
    const newRecord: SocialScoreRecord = {
      region_id: fRegionId as RegionId,
      social_score: fSliders.social_score,
      hostel_density: fSliders.hostel_density,
      solo_traveler_ratio: fSliders.solo_traveler_ratio,
      english_prevalence: fSliders.english_prevalence,
      common_nationalities: fNat,
      party_scene: fSliders.party_scene,
      community_events: fEvents,
    };
    setSocialOverride(fRegionId as RegionId, newRecord);
    invalidateEffectiveData();
    toast.success(`Added social record for ${fRegionId}`);
    setAddOpen(false);
    resetForm();
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-text-secondary">Social scene data per region.</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}>+ Add Social</Button>
            <JsonImportExport
              data={Object.entries(data.social).map(([id, v]) => ({ ...v, region_id: id }))}
              onImport={(records) => {
                records.forEach((r: any) => { if (r.region_id) { const { region_id, ...patch } = r; setSocialOverride(region_id, patch); } });
                invalidateEffectiveData();
              }}
              onReset={() => { if (confirm("Reset all social overrides?")) { resetSource("social"); invalidateEffectiveData(); } }}
              exportFilename="social.json"
              label="social"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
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
            {/* task2-data-entry: list newly-added social records for regions not in REGION_LIST */}
            {Object.keys(overrides)
              .filter((id) => !REGION_LIST.some((r) => r.region_id === id) && !SOCIAL[id])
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

          <div className="lg:col-span-2 bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-lg">{countryFlag(REGION_LIST.find((r) => r.region_id === selected)?.country_code || "")}</span>
              <h3 className="font-heading font-bold text-text-primary">{REGION_LIST.find((r) => r.region_id === selected)?.region_name ?? selected}</h3>
            </div>

            {social && (
              <>
                <div className="space-y-3">
                  {FIELDS.map((f) => (
                    <div key={String(f.key)}>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-text-secondary">{f.label}</label>
                        <span className="font-mono text-xs text-text-primary">{Math.round((social[f.key] as number) * 100)}{f.suffix || "/100"}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={social[f.key] as number}
                        onChange={(e) => setSocialOverride(selected, { [f.key]: Number(e.target.value) })}
                        className="w-full accent-rose-500"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-2 border-t border-surface-3">
                  <div>
                    <label className="text-xs text-text-secondary">Common Nationalities</label>
                    <textarea
                      value={social.common_nationalities}
                      onChange={(e) => setSocialOverride(selected, { common_nationalities: e.target.value })}
                      className="w-full mt-1 text-xs border border-surface-3 rounded p-2 bg-surface-0 text-text-primary resize-y"
                      rows={2}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-text-secondary">Community Events</label>
                    <textarea
                      value={social.community_events}
                      onChange={(e) => setSocialOverride(selected, { community_events: e.target.value })}
                      className="w-full mt-1 text-xs border border-surface-3 rounded p-2 bg-surface-0 text-text-primary resize-y"
                      rows={2}
                    />
                  </div>
                </div>

                {overrides[selected] && (
                  <button onClick={() => { clearSocialOverride(selected); invalidateEffectiveData(); }} className="text-xs text-rose-600 hover:underline">
                    Revert this region
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* task2-data-entry: Add Social dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Social Record</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label htmlFor="s-region">Region</Label>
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
            {SLIDER_FIELDS.map((f) => (
              <div key={f.key}>
                <div className="flex items-center justify-between mb-1">
                  <Label>{f.label}</Label>
                  <span className="font-mono text-xs text-text-primary">{Math.round(fSliders[f.key] * 100)}</span>
                </div>
                <Slider
                  min={0}
                  max={1}
                  step={0.05}
                  value={[fSliders[f.key]]}
                  onValueChange={(v) => setFSliders((prev) => ({ ...prev, [f.key]: v[0] }))}
                />
              </div>
            ))}
            <div>
              <Label htmlFor="s-nat">Common Nationalities</Label>
              <Input id="s-nat" value={fNat} onChange={(e) => setFNat(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="s-events">Community Events</Label>
              <Input id="s-events" value={fEvents} onChange={(e) => setFEvents(e.target.value)} className="mt-1" />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleAddSocial} className="brand-gradient text-white border-0">Add Social</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
