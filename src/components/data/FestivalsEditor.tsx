"use client";

import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { getEffectiveDataBundle, invalidateEffectiveData } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { countryFlag } from "@/lib/utils/format";
import { JsonImportExport } from "./JsonImportExport";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { v4 as uuidv4 } from "uuid";
import { toast } from "sonner";
import type { FestivalEvent } from "@/types";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function FestivalsEditor() {
  const setFestivalOverride = useDataOverridesStore((s) => s.setFestivalOverride);
  const addFestival = useDataOverridesStore((s) => s.addFestival);
  const removeFestival = useDataOverridesStore((s) => s.removeFestival);
  const festivalAdded = useDataOverridesStore((s) => s.festivalAdded);
  const festivalRemoved = useDataOverridesStore((s) => s.festivalRemoved);
  const resetSource = useDataOverridesStore((s) => s.resetSource);
  const data = getEffectiveDataBundle();
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRegion, setNewRegion] = useState("TH-S");
  const [newMonth, setNewMonth] = useState("4");

  function handleAdd() {
    // P1-14: validate inputs before creating
    if (!newName.trim()) {
      toast.error("Festival name is required");
      return;
    }
    const month = Number(newMonth);
    if (isNaN(month) || month < 1 || month > 12) {
      toast.error("Month must be a number between 1 and 12");
      return;
    }
    if (!REGION_LIST.some((r) => r.region_id === newRegion)) {
      toast.error(`Invalid region ID: ${newRegion}`);
      return;
    }
    const newFestival: FestivalEvent = {
      festival_id: uuidv4(),
      region_id: newRegion,
      name: newName.trim(),
      tier: 2,
      month,
      day_of_month: null,
      duration_days: 1,
      recurrence: "annual",
      is_lunar_based: false,
      importance: 0.5,
      notes: "User-added festival",
    };
    addFestival(newFestival);
    invalidateEffectiveData();
    toast.success(`Added festival: ${newName}`);
    setAddOpen(false);
    setNewName("");
    setNewMonth("4");
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-text-secondary">{data.festivals.length} festival events across all regions.</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}>+ Add Festival</Button>
            <JsonImportExport
              data={data.festivals}
              onImport={(records, mode) => {
                // P1-13: upsert by festival_id instead of always adding duplicates.
                // For each imported festival, if a festival with the same id
                // already exists, override it; otherwise add it. In "replace"
                // mode, clear festivalAdded first.
                if (mode === "replace") {
                  // Clear all user-added festivals first
                  festivalAdded.forEach((f) => removeFestival(f.festival_id));
                }
                const existingIds = new Set(data.festivals.map((f) => f.festival_id));
                records.forEach((f: FestivalEvent) => {
                  if (existingIds.has(f.festival_id)) {
                    setFestivalOverride(f.festival_id, f);
                  } else {
                    addFestival({ ...f, festival_id: f.festival_id || uuidv4() });
                  }
                });
                invalidateEffectiveData();
              }}
              onReset={() => { resetSource("festivals"); invalidateEffectiveData(); }}
              exportFilename="festivals.json"
              label="festivals"
            />
          </div>
        </div>

        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-surface-3 bg-surface-1">
                  <th className="px-3 py-2 text-left text-text-tertiary">Festival</th>
                  <th className="px-3 py-2 text-left text-text-tertiary">Region</th>
                  <th className="px-3 py-2 text-left text-text-tertiary">Month</th>
                  <th className="px-3 py-2 text-center text-text-tertiary">Tier</th>
                  <th className="px-3 py-2 text-center text-text-tertiary"></th>
                </tr>
              </thead>
              <tbody>
                {data.festivals.map((f) => {
                  const region = REGION_LIST.find((r) => r.region_id === f.region_id);
                  const isAdded = festivalAdded.some((fa) => fa.festival_id === f.festival_id);
                  const isRemoved = festivalRemoved.includes(f.festival_id);
                  if (isRemoved) return null;
                  return (
                    <tr key={f.festival_id} className={cn("border-b border-surface-3", isAdded && "bg-emerald-50/50 dark:bg-emerald-950/20")}>
                      <td className="px-3 py-2">
                        <input
                          value={f.name}
                          onChange={(e) => setFestivalOverride(f.festival_id, { name: e.target.value })}
                          className="font-medium text-text-primary bg-transparent border-0 w-40 focus:outline-none focus:ring-1 focus:ring-rose-400 rounded px-1"
                          aria-label={`Festival name: ${f.name}`}
                        />
                        {f.notes && <div className="text-[9px] text-text-tertiary">{f.notes}</div>}
                      </td>
                      <td className="px-3 py-2">
                        <span>{region ? countryFlag(region.country_code) : ""}</span>
                        <span className="font-mono text-text-secondary ml-1">{f.region_id}</span>
                      </td>
                      <td className="px-3 py-2 text-text-secondary">{MONTHS[f.month - 1] ?? "?"}</td>
                      <td className="px-3 py-2 text-center">
                        <select
                          value={f.tier}
                          onChange={(e) => setFestivalOverride(f.festival_id, { tier: Number(e.target.value) as 1 | 2 | 3 })}
                          className="text-xs border border-surface-3 rounded bg-surface-0 text-text-primary px-1 py-0.5"
                          aria-label={`Tier for ${f.name}`}
                        >
                          <option value={1}>⭐⭐⭐</option>
                          <option value={2}>⭐⭐</option>
                          <option value={3}>⭐</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button onClick={() => { removeFestival(f.festival_id); invalidateEffectiveData(); }} className="text-text-muted hover:text-rose-600 text-xs">delete</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* P1-14: proper modal form with validation instead of prompt() */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Festival</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label htmlFor="fest-name">Festival name</Label>
              <Input id="fest-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Songkran" className="mt-1" />
            </div>
            <div>
              <Label htmlFor="fest-region">Region</Label>
              <Select value={newRegion} onValueChange={setNewRegion}>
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
            <div>
              <Label htmlFor="fest-month">Month (1–12)</Label>
              <Input id="fest-month" type="number" min={1} max={12} value={newMonth} onChange={(e) => setNewMonth(e.target.value)} className="mt-1" />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleAdd} className="brand-gradient text-white border-0">Add Festival</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
