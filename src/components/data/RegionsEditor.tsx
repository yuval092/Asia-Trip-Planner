"use client";

import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { getEffectiveDataBundle, invalidateEffectiveData } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { countryFlag, countryName } from "@/lib/utils/format";
import { JsonImportExport } from "./JsonImportExport";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import type { TravelRegion, ClimateZone, ElevationProfile, CountryCode } from "@/types";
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

// Valid country codes (drawn from countryFlag/countryName tables in format.ts)
const COUNTRY_CODES: CountryCode[] = [
  "TH", "VN", "IN", "NP", "PH", "JP", "ID", "MN", "CN", "TW", "LK",
  "LA", "KH", "GE", "KG",
];

const CLIMATE_ZONES: ClimateZone[] = [
  "tropical_monsoon",
  "himalayan_alpine",
  "subtropical_highland",
  "tropical_savanna",
  "arid",
  "humid_subtropical",
  "oceanic",
];

const ELEVATION_PROFILES: ElevationProfile[] = [
  "sea_level",
  "coastal",
  "mid_elevation",
  "high_altitude",
];

export function RegionsEditor() {
  const overrides = useDataOverridesStore((s) => s.regions);
  const setRegionOverride = useDataOverridesStore((s) => s.setRegionOverride);
  const clearRegionOverride = useDataOverridesStore((s) => s.clearRegionOverride);
  const resetSource = useDataOverridesStore((s) => s.resetSource);
  const data = getEffectiveDataBundle();

  // Iterate over effective regions: static REGION_LIST plus any newly added
  // region overrides that aren't in the static list (task2-data-entry).
  const effectiveRegionIds = new Set<string>(REGION_LIST.map((r) => r.region_id));
  const addedRegionIds = Object.keys(overrides).filter((id) => !effectiveRegionIds.has(id));
  const allRegions: TravelRegion[] = [
    ...REGION_LIST,
    ...addedRegionIds
      .map((id) => data.regions[id])
      .filter((r): r is TravelRegion => !!r),
  ];

  // Add Region dialog state
  const [addOpen, setAddOpen] = useState(false);
  const [fRegionId, setFRegionId] = useState("");
  const [fRegionName, setFRegionName] = useState("");
  const [fCountryCode, setFCountryCode] = useState<CountryCode>("TH");
  const [fEmoji, setFEmoji] = useState("📍");
  const [fLat, setFLat] = useState("0");
  const [fLng, setFLng] = useState("0");
  const [fClimate, setFClimate] = useState<ClimateZone>("tropical_monsoon");
  const [fElevation, setFElevation] = useState<ElevationProfile>("sea_level");
  const [fMaxElev, setFMaxElev] = useState("0");
  const [fBudgetMin, setFBudgetMin] = useState("20");
  const [fBudgetMax, setFBudgetMax] = useState("50");

  function resetForm() {
    setFRegionId("");
    setFRegionName("");
    setFCountryCode("TH");
    setFEmoji("📍");
    setFLat("0");
    setFLng("0");
    setFClimate("tropical_monsoon");
    setFElevation("sea_level");
    setFMaxElev("0");
    setFBudgetMin("20");
    setFBudgetMax("50");
  }

  function handleAdd() {
    // Validate region_id format: CC-R (country code + dash + region code)
    const id = fRegionId.trim();
    if (!id) {
      toast.error("Region ID is required");
      return;
    }
    if (!/^[A-Z]{2}-[A-Z0-9]+$/.test(id)) {
      toast.error("Region ID must be in format CC-R (e.g. TH-S, IN-HP, NP-K)");
      return;
    }
    if (data.regions[id]) {
      toast.error(`Region ID ${id} already exists`);
      return;
    }
    if (!fRegionName.trim()) {
      toast.error("Region name is required");
      return;
    }
    if (!COUNTRY_CODES.includes(fCountryCode)) {
      toast.error(`Invalid country code: ${fCountryCode}`);
      return;
    }
    const lat = Number(fLat);
    const lng = Number(fLng);
    const maxElev = Number(fMaxElev);
    const budgetMin = Number(fBudgetMin);
    const budgetMax = Number(fBudgetMax);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      toast.error("Latitude must be between -90 and 90");
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      toast.error("Longitude must be between -180 and 180");
      return;
    }
    if (!Number.isFinite(maxElev) || maxElev < 0) {
      toast.error("Max elevation must be a non-negative number");
      return;
    }
    if (!Number.isFinite(budgetMin) || budgetMin < 0) {
      toast.error("Daily budget min must be a non-negative number");
      return;
    }
    if (!Number.isFinite(budgetMax) || budgetMax < 0) {
      toast.error("Daily budget max must be a non-negative number");
      return;
    }
    if (budgetMin > budgetMax) {
      toast.error("Daily budget min cannot exceed max");
      return;
    }

    const newRegion: TravelRegion = {
      region_id: id,
      country_code: fCountryCode,
      region_name: fRegionName.trim(),
      emoji: fEmoji.trim() || "📍",
      destinations: [],
      lat,
      lng,
      climate_zone: fClimate,
      elevation_profile: fElevation,
      min_elevation_m: 0,
      max_elevation_m: maxElev,
      requires_acclimatization: fElevation === "high_altitude" || maxElev >= 3000,
      health_risk_score: 0.2,
      connectivity_score: 0.5,
      peak_months: [],
      shoulder_months: [],
      off_months: [],
      recommended_duration_days: [7, 14],
      daily_budget_usd: [budgetMin, budgetMax],
      attractions: "",
      transport_connections: [],
      confidence_score: 0.6,
      hidden_by_default: false,
    };

    setRegionOverride(id, newRegion);
    invalidateEffectiveData();
    toast.success(`Added region: ${newRegion.region_name} (${id})`);
    setAddOpen(false);
    resetForm();
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-text-secondary">
            Edit region master data: name, coordinates, elevation, budget, and peak months. ({allRegions.length} regions)
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}>+ Add Region</Button>
            <JsonImportExport
              data={Object.values(data.regions)}
              onImport={(records) => {
                records.forEach((r: Partial<TravelRegion>) => {
                  if (r.region_id) setRegionOverride(r.region_id, r);
                });
                invalidateEffectiveData();
              }}
              onReset={() => { if (confirm("Reset all region overrides?")) { resetSource("regions"); invalidateEffectiveData(); } }}
              exportFilename="regions.json"
              label="regions"
            />
          </div>
        </div>

        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-surface-3 bg-surface-1">
                <th className="px-3 py-2 text-left text-text-tertiary">Region</th>
                <th className="px-3 py-2 text-left text-text-tertiary">Lat</th>
                <th className="px-3 py-2 text-left text-text-tertiary">Lng</th>
                <th className="px-3 py-2 text-left text-text-tertiary">Max Elev (m)</th>
                <th className="px-3 py-2 text-left text-text-tertiary">Daily Budget</th>
                <th className="px-3 py-2 text-left text-text-tertiary">Peak Months</th>
                <th className="px-3 py-2 text-center text-text-tertiary"></th>
              </tr>
            </thead>
            <tbody>
              {allRegions.map((r) => {
                const effective = data.regions[r.region_id];
                if (!effective) return null;
                const modified = !!overrides[r.region_id];
                const isAdded = !effectiveRegionIds.has(r.region_id);
                return (
                  <tr key={r.region_id} className={cn("border-b border-surface-3", modified && "bg-amber-50/50 dark:bg-amber-950/20", isAdded && "bg-emerald-50/50 dark:bg-emerald-950/20")}>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <span>{countryFlag(r.country_code)}</span>
                        <div>
                          <input
                            value={effective.region_name}
                            onChange={(e) => setRegionOverride(r.region_id, { region_name: e.target.value })}
                            className="font-medium text-text-primary bg-transparent border-0 w-32 focus:outline-none focus:ring-1 focus:ring-rose-400 rounded px-1"
                          />
                          <div className="text-[9px] text-text-tertiary font-mono">{r.region_id} · {countryName(r.country_code)}</div>
                        </div>
                        {modified && <span className="text-amber-500 text-[10px]" title="Modified">🟠</span>}
                        {isAdded && <span className="text-emerald-500 text-[10px]" title="User-added">🟢</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2"><NumInput value={effective.lat} onChange={(v) => setRegionOverride(r.region_id, { lat: v })} step={0.01} /></td>
                    <td className="px-3 py-2"><NumInput value={effective.lng} onChange={(v) => setRegionOverride(r.region_id, { lng: v })} step={0.01} /></td>
                    <td className="px-3 py-2"><NumInput value={effective.max_elevation_m} onChange={(v) => setRegionOverride(r.region_id, { max_elevation_m: v })} /></td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        $<NumInput value={effective.daily_budget_usd[0]} onChange={(v) => setRegionOverride(r.region_id, { daily_budget_usd: [v, effective.daily_budget_usd[1]] })} />
                        –<NumInput value={effective.daily_budget_usd[1]} onChange={(v) => setRegionOverride(r.region_id, { daily_budget_usd: [effective.daily_budget_usd[0], v] })} />
                      </div>
                    </td>
                    <td className="px-3 py-2 text-text-tertiary">{effective.peak_months.join(", ")}</td>
                    <td className="px-3 py-2 text-center">
                      {(modified || isAdded) && <button onClick={() => { clearRegionOverride(r.region_id); invalidateEffectiveData(); }} className="text-text-muted hover:text-rose-600 text-xs">revert</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Region dialog (task2-data-entry) */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Region</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label htmlFor="reg-id">Region ID (format CC-R, e.g. TH-S)</Label>
              <Input id="reg-id" value={fRegionId} onChange={(e) => setFRegionId(e.target.value.toUpperCase())} placeholder="TH-S" className="mt-1 font-mono" />
            </div>
            <div>
              <Label htmlFor="reg-name">Region Name</Label>
              <Input id="reg-name" value={fRegionName} onChange={(e) => setFRegionName(e.target.value)} placeholder="e.g. South Thailand" className="mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="reg-country">Country Code</Label>
                <Select value={fCountryCode} onValueChange={(v) => setFCountryCode(v as CountryCode)}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-60">
                    {COUNTRY_CODES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {countryFlag(c)} {countryName(c)} ({c})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="reg-emoji">Emoji</Label>
                <Input id="reg-emoji" value={fEmoji} onChange={(e) => setFEmoji(e.target.value)} placeholder="📍" className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="reg-lat">Latitude (-90 to 90)</Label>
                <Input id="reg-lat" type="number" min={-90} max={90} step={0.01} value={fLat} onChange={(e) => setFLat(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="reg-lng">Longitude (-180 to 180)</Label>
                <Input id="reg-lng" type="number" min={-180} max={180} step={0.01} value={fLng} onChange={(e) => setFLng(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="reg-climate">Climate Zone</Label>
                <Select value={fClimate} onValueChange={(v) => setFClimate(v as ClimateZone)}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CLIMATE_ZONES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="reg-elev">Elevation Profile</Label>
                <Select value={fElevation} onValueChange={(v) => setFElevation(v as ElevationProfile)}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ELEVATION_PROFILES.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="reg-maxelev">Max Elevation (m)</Label>
              <Input id="reg-maxelev" type="number" min={0} value={fMaxElev} onChange={(e) => setFMaxElev(e.target.value)} className="mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="reg-bmin">Daily Budget Min (USD)</Label>
                <Input id="reg-bmin" type="number" min={0} value={fBudgetMin} onChange={(e) => setFBudgetMin(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="reg-bmax">Daily Budget Max (USD)</Label>
                <Input id="reg-bmax" type="number" min={0} value={fBudgetMax} onChange={(e) => setFBudgetMax(e.target.value)} className="mt-1" />
              </div>
            </div>
            <p className="text-xs text-text-tertiary">
              New region defaults: confidence_score 0.6, hidden_by_default false, recommended_duration_days [7,14].
              requires_acclimatization auto-set when elevation_profile is high_altitude or max_elevation_m ≥ 3000.
            </p>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleAdd} className="brand-gradient text-white border-0">Add Region</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NumInput({ value, onChange, step = 1 }: { value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <input
      type="number"
      value={value}
      step={step}
      onChange={(e) => onChange(Number(e.target.value))}
      className="font-mono text-xs w-16 border border-surface-3 rounded px-1 py-0.5 bg-surface-0 text-text-primary"
    />
  );
}
