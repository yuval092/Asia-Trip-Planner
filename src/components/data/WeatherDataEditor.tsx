"use client";

import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { getEffectiveDataBundle, invalidateEffectiveData } from "@/lib/data/effective";
import { WEATHER } from "@/lib/data";
import { REGION_LIST } from "@/lib/data";
import { countryFlag, weatherCategoryColor } from "@/lib/utils/format";
import { JsonImportExport } from "./JsonImportExport";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { WeatherRecord, WeatherCategory, HalfMonth } from "@/types";
import { toast } from "sonner";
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FIELDS: Array<{ key: keyof WeatherRecord; label: string; min: number; max: number; step: number }> = [
  { key: "weather_score", label: "Weather Score (0–1)", min: 0, max: 1, step: 0.05 },
  { key: "temp_avg_c", label: "Temperature (°C)", min: -10, max: 50, step: 1 },
  { key: "rainfall_mm", label: "Rainfall (mm)", min: 0, max: 1000, step: 10 },
  { key: "rainy_days", label: "Rainy Days", min: 0, max: 31, step: 1 },
  { key: "humidity_pct", label: "Humidity (%)", min: 0, max: 100, step: 1 },
  { key: "uv_index", label: "UV Index", min: 0, max: 12, step: 0.5 },
];

const CATEGORY_THRESHOLD: Array<[number, WeatherCategory]> = [
  [0.75, "EXCELLENT"],
  [0.55, "GOOD"],
  [0.35, "REASONABLE"],
  [0, "NOT_RECOMMENDED"],
];

function categoryForScore(score: number): WeatherCategory {
  for (const [threshold, cat] of CATEGORY_THRESHOLD) {
    if (score >= threshold) return cat;
  }
  return "NOT_RECOMMENDED";
}

export function WeatherDataEditor() {
  const [selectedRegion, setSelectedRegion] = useState<string>(REGION_LIST[0].region_id);
  const overrides = useDataOverridesStore((s) => s.weather);
  const setWeatherOverride = useDataOverridesStore((s) => s.setWeatherOverride);
  const clearWeatherOverride = useDataOverridesStore((s) => s.clearWeatherOverride);
  const importWeatherDataset = useDataOverridesStore((s) => s.importWeatherDataset);
  const resetSource = useDataOverridesStore((s) => s.resetSource);

  const region = REGION_LIST.find((r) => r.region_id === selectedRegion)!;
  const weather = WEATHER.filter((w) => w.region_id === selectedRegion);

  // task2-data-entry: "+ Add Month" dialog state
  const [addOpen, setAddOpen] = useState(false);
  const [fMonth, setFMonth] = useState("1");
  const [fHalf, setFHalf] = useState<HalfMonth>(1);
  const [fScore, setFScore] = useState("0.8");
  const [fTemp, setFTemp] = useState("25");
  const [fRainfall, setFRainfall] = useState("100");
  const [fRainyDays, setFRainyDays] = useState("10");
  const [fHumidity, setFHumidity] = useState("70");
  const [fUv, setFUv] = useState("6");
  const [fNotes, setFNotes] = useState("User-added weather record");

  function resetAddForm() {
    setFMonth("1");
    setFHalf(1);
    setFScore("0.8");
    setFTemp("25");
    setFRainfall("100");
    setFRainyDays("10");
    setFHumidity("70");
    setFUv("6");
    setFNotes("User-added weather record");
  }

  function handleAddMonth() {
    const month = Number(fMonth);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      toast.error("Month must be an integer between 1 and 12");
      return;
    }
    // Check if a record already exists for this month/half (in base or overrides)
    const existing = getRecord(month, fHalf);
    if (existing) {
      toast.error(`${selectedRegion} month ${month} H${fHalf} already has a record`);
      return;
    }
    const score = Number(fScore);
    const temp = Number(fTemp);
    const rainfall = Number(fRainfall);
    const rainyDays = Number(fRainyDays);
    const humidity = Number(fHumidity);
    const uv = Number(fUv);
    if (Number.isNaN(score) || score < 0 || score > 1) {
      toast.error("Weather score must be between 0 and 1");
      return;
    }
    if (Number.isNaN(temp)) { toast.error("Temperature must be a number"); return; }
    if (Number.isNaN(rainfall) || rainfall < 0) { toast.error("Rainfall must be ≥ 0"); return; }
    if (Number.isNaN(rainyDays) || rainyDays < 0 || rainyDays > 31) { toast.error("Rainy days must be 0–31"); return; }
    if (Number.isNaN(humidity) || humidity < 0 || humidity > 100) { toast.error("Humidity must be 0–100"); return; }
    if (Number.isNaN(uv) || uv < 0 || uv > 12) { toast.error("UV index must be 0–12"); return; }

    const newRecord: WeatherRecord = {
      region_id: selectedRegion,
      month,
      half: fHalf,
      temp_avg_c: temp,
      rainfall_mm: rainfall,
      rainy_days: rainyDays,
      humidity_pct: humidity,
      uv_index: uv,
      sea_swell_m: null,
      typhoon_risk: false,
      weather_category: categoryForScore(score),
      weather_score: score,
      hiking_suitability: score,
      beach_suitability: score,
      notes: fNotes,
    };
    setWeatherOverride(newRecord);
    invalidateEffectiveData();
    toast.success(`Added weather record: ${selectedRegion} ${MONTHS[month - 1]} H${fHalf}`);
    setAddOpen(false);
    resetAddForm();
  }

  function getRecord(month: number, half: 1 | 2): WeatherRecord | undefined {
    // P1-17: return undefined when no record matches (was weather[0] — January
    // H1 data applied to July with no warning).
    const key = `${selectedRegion}-${month}-${half}`;
    const override = overrides[key];
    if (override) return override;
    return weather.find((w) => w.month === month && w.half === half);
  }

  function updateField(month: number, half: 1 | 2, field: keyof WeatherRecord, value: number) {
    const base = getRecord(month, half);
    // P1-17: if no base record exists, create a fresh one for this month/half
    const fallback: WeatherRecord = {
      region_id: selectedRegion, month, half,
      temp_avg_c: 25, rainfall_mm: 100, rainy_days: 10, humidity_pct: 70,
      uv_index: 6, sea_swell_m: null, typhoon_risk: false,
      weather_category: categoryForScore(0.5), weather_score: 0.5,
      hiking_suitability: 0.5, beach_suitability: 0.5, notes: "",
    };
    const updated: WeatherRecord = { ...(base ?? fallback), [field]: value };
    if (field === "weather_score") {
      updated.weather_category = categoryForScore(value);
    }
    setWeatherOverride(updated);
    invalidateEffectiveData();
  }

  function isModified(month: number, half: 1 | 2): boolean {
    return !!overrides[`${selectedRegion}-${month}-${half}`];
  }

  function revertCell(month: number, half: 1 | 2) {
    clearWeatherOverride(`${selectedRegion}-${month}-${half}`);
    invalidateEffectiveData();
    toast.success("Reverted to default");
  }

  function exportData(): WeatherRecord[] {
    return getEffectiveDataBundle().weather.filter((w) => w.region_id === selectedRegion);
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Header with controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-lg">{countryFlag(region.country_code)}</span>
            <select
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="h-9 border border-surface-3 rounded-lg px-3 bg-surface-0 text-text-primary text-sm font-medium"
            >
              {REGION_LIST.map((r) => (
                <option key={r.region_id} value={r.region_id}>{r.region_name} ({r.region_id})</option>
              ))}
            </select>
          </div>
          <div className="flex-1" />
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}>+ Add Month</Button>
          <JsonImportExport
            data={exportData()}
            onImport={(records, mode) => {
              importWeatherDataset(records.filter((r) => r.region_id === selectedRegion), mode);
              invalidateEffectiveData();
            }}
            onReset={() => {
              if (confirm("Reset ALL weather overrides?")) {
                resetSource("weather");
                invalidateEffectiveData();
              }
            }}
            exportFilename={`weather-${selectedRegion}.json`}
            label="weather"
          />
        </div>

        {/* Override indicator */}
        <div className="text-xs text-text-tertiary flex items-center gap-2">
          <span className="text-amber-500">🟠</span> = modified from default
          <span className="ml-3">Override count: {Object.keys(overrides).filter((k) => k.startsWith(selectedRegion)).length}</span>
        </div>

        {/* Editable grids */}
        <div className="space-y-4">
          {FIELDS.map((field) => (
            <div key={String(field.key)} className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
              <div className="text-xs font-semibold text-text-secondary mb-2">{field.label}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr>
                      <th className="px-2 py-1 text-left text-text-tertiary w-10">Half</th>
                      {MONTHS.map((m) => <th key={m} className="px-1 py-1 text-center text-[10px] text-text-tertiary min-w-[60px]">{m}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {([1, 2] as const).map((half) => (
                      <tr key={half}>
                        <td className="px-2 py-1 text-text-tertiary font-mono">H{half}</td>
                        {MONTHS.map((_, mIdx) => {
                          const month = mIdx + 1;
                          const record = getRecord(month, half);
                          const modified = isModified(month, half);
                          // P1-17: handle missing record gracefully
                          const value = record ? (record[field.key] as number) : 0;
                          return (
                            <td key={month} className="px-1 py-1 text-center relative group">
                              <input
                                type="number"
                                min={field.min}
                                max={field.max}
                                step={field.step}
                                value={value}
                                placeholder={record ? undefined : "—"}
                                onChange={(e) => updateField(month, half, field.key, Number(e.target.value))}
                                className={cn(
                                  "w-full text-center text-[10px] font-mono border rounded px-1 py-0.5 bg-surface-0 text-text-primary",
                                  modified ? "border-amber-400 bg-amber-50 dark:bg-amber-950/30" : "border-surface-3",
                                  !record && "bg-surface-2 text-text-muted italic",
                                  field.key === "weather_score" && record && cn("font-semibold", weatherCategoryColor(record.weather_category)),
                                )}
                              />
                              {modified && (
                                <button
                                  onClick={() => revertCell(month, half)}
                                  className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-500 text-white rounded-full text-[8px] opacity-0 group-hover:opacity-100 transition-opacity"
                                  title="Revert"
                                >
                                  ×
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>

        {/* Bulk operations */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3">Bulk Operations</h3>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => {
                // Copy from another region
                const fromRegion = prompt("Copy from region (region_id):", "TH-S");
                if (!fromRegion) return;
                const fromWeather = WEATHER.filter((w) => w.region_id === fromRegion);
                if (fromWeather.length === 0) { toast.error("Source region has no weather data"); return; }
                fromWeather.forEach((w) => setWeatherOverride({ ...w, region_id: selectedRegion }));
                invalidateEffectiveData();
                toast.success(`Copied weather from ${fromRegion} to ${selectedRegion}`);
              }}
            >
              Copy from region…
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => {
                const val = Number(prompt("Set all weather scores to (0–1):", "0.8"));
                if (isNaN(val)) return;
                for (let m = 1; m <= 12; m++) {
                  for (const half of [1, 2] as const) {
                    const base = getRecord(m, half);
                    // P1-17: if no base record exists, create a fresh one for this month/half
                    const fallback: WeatherRecord = {
                      region_id: selectedRegion, month: m, half,
                      temp_avg_c: 25, rainfall_mm: 100, rainy_days: 10, humidity_pct: 70,
                      uv_index: 6, sea_swell_m: null, typhoon_risk: false,
                      weather_category: categoryForScore(val), weather_score: val,
                      hiking_suitability: 0.5, beach_suitability: 0.5, notes: "",
                    };
                    setWeatherOverride({ ...(base ?? fallback), weather_score: val, weather_category: categoryForScore(val) });
                  }
                }
                invalidateEffectiveData();
                toast.success(`Set all scores to ${val}`);
              }}
            >
              Set all scores…
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-xs hover:text-rose-600"
              onClick={() => {
                if (confirm(`Revert all overrides for ${selectedRegion}?`)) {
                  Object.keys(overrides).filter((k) => k.startsWith(selectedRegion)).forEach(clearWeatherOverride);
                  invalidateEffectiveData();
                  toast.success("Reverted all overrides for region");
                }
              }}
            >
              Revert this region
            </Button>
          </div>
        </div>
      </div>

      {/* task2-data-entry: Add Month dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Weather Record — {region.region_name} ({selectedRegion})</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="w-month">Month (1–12)</Label>
                <Select value={fMonth} onValueChange={setFMonth}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="w-half">Half</Label>
                <Select value={String(fHalf)} onValueChange={(v) => setFHalf(Number(v) as HalfMonth)}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">H1 (days 1–15)</SelectItem>
                    <SelectItem value="2">H2 (days 16–31)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="w-score">Weather Score (0–1)</Label>
                <Input id="w-score" type="number" min={0} max={1} step={0.05} value={fScore} onChange={(e) => setFScore(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="w-temp">Temperature (°C)</Label>
                <Input id="w-temp" type="number" value={fTemp} onChange={(e) => setFTemp(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="w-rain">Rainfall (mm)</Label>
                <Input id="w-rain" type="number" min={0} value={fRainfall} onChange={(e) => setFRainfall(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="w-rdays">Rainy Days (0–31)</Label>
                <Input id="w-rdays" type="number" min={0} max={31} value={fRainyDays} onChange={(e) => setFRainyDays(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="w-hum">Humidity (0–100%)</Label>
                <Input id="w-hum" type="number" min={0} max={100} value={fHumidity} onChange={(e) => setFHumidity(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="w-uv">UV Index (0–12)</Label>
                <Input id="w-uv" type="number" min={0} max={12} step={0.5} value={fUv} onChange={(e) => setFUv(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <Label htmlFor="w-notes">Notes</Label>
              <Input id="w-notes" value={fNotes} onChange={(e) => setFNotes(e.target.value)} className="mt-1" />
            </div>
            <p className="text-xs text-text-tertiary">
              Only month/half combinations that don&apos;t already have a record can be added.
              hiking_suitability and beach_suitability default to the weather score.
            </p>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleAddMonth} className="brand-gradient text-white border-0">Add Record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
