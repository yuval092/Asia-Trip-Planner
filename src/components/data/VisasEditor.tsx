"use client";

import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { getEffectiveDataBundle, invalidateEffectiveData } from "@/lib/data/effective";
import { REGION_LIST, VISAS } from "@/lib/data";
import { countryName, countryFlag } from "@/lib/utils/format";
import { JsonImportExport } from "./JsonImportExport";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import type { VisaRequirement, VisaType, CountryCode } from "@/types";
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

const VISA_TYPES: VisaType[] = ["VISA_FREE", "VOA", "E_VISA", "ADVANCE", "UNKNOWN"];

// Country codes are derived from REGION_LIST (only regions/transport that exist in data sources).
const COUNTRY_CODES: CountryCode[] = Array.from(
  new Set(REGION_LIST.map((r) => r.country_code)),
);

export function VisasEditor() {
  const overrides = useDataOverridesStore((s) => s.visas);
  const setVisaOverride = useDataOverridesStore((s) => s.setVisaOverride);
  const clearVisaOverride = useDataOverridesStore((s) => s.clearVisaOverride); // P1-16
  const resetSource = useDataOverridesStore((s) => s.resetSource);
  const data = getEffectiveDataBundle();

  // task2-data-entry: "+ Add Visa" dialog state
  const [addOpen, setAddOpen] = useState(false);
  const [fVisaId, setFVisaId] = useState("");
  const [fCountry, setFCountry] = useState<CountryCode>("TH");
  const [fPassport, setFPassport] = useState("EU");
  const [fType, setFType] = useState<VisaType>("VISA_FREE");
  const [fFee, setFFee] = useState("0");
  const [fMaxStay, setFMaxStay] = useState("30");
  const [fProcDays, setFProcDays] = useState("0");
  const [fMulti, setFMulti] = useState(false);

  function resetForm() {
    setFVisaId("");
    setFCountry("TH");
    setFPassport("EU");
    setFType("VISA_FREE");
    setFFee("0");
    setFMaxStay("30");
    setFProcDays("0");
    setFMulti(false);
  }

  function handleAddVisa() {
    const id = fVisaId.trim();
    if (!id) {
      toast.error("Visa ID is required");
      return;
    }
    if (!/^[A-Z]{2}-[A-Z]+-[A-Z0-9_]+$/.test(id)) {
      toast.error("Visa ID must follow the pattern CC-PASSPORT-TYPE (e.g. TH-EU-VISA_FREE)");
      return;
    }
    if (data.visas.some((v) => v.visa_id === id)) {
      toast.error(`Visa ID ${id} already exists`);
      return;
    }
    if (!COUNTRY_CODES.includes(fCountry)) {
      toast.error(`Invalid country code: ${fCountry}`);
      return;
    }
    if (!fPassport.trim()) {
      toast.error("Passport nationality is required");
      return;
    }
    const fee = Number(fFee);
    const maxStay = Number(fMaxStay);
    const procDays = Number(fProcDays);
    if (!Number.isFinite(fee) || fee < 0) { toast.error("Fee must be ≥ 0"); return; }
    if (!Number.isFinite(maxStay) || maxStay < 0) { toast.error("Max stay must be ≥ 0"); return; }
    if (!Number.isFinite(procDays) || procDays < 0) { toast.error("Processing days must be ≥ 0"); return; }

    const newVisa: VisaRequirement = {
      visa_id: id,
      country_code: fCountry,
      passport_nationality: fPassport.trim(),
      visa_type: fType,
      fee_usd: fee,
      max_stay_days: maxStay,
      processing_days: procDays,
      multiple_entry: fMulti,
      extendable: false,
      extension_days: null,
      notes: "User-added visa record",
    };
    setVisaOverride(id, newVisa);
    invalidateEffectiveData();
    toast.success(`Added visa: ${id}`);
    setAddOpen(false);
    resetForm();
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-text-secondary">{data.visas.length} visa requirements per country/passport.</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}>+ Add Visa</Button>
            <JsonImportExport
              data={data.visas}
              onImport={(records) => {
                records.forEach((v: any) => { if (v.visa_id) setVisaOverride(v.visa_id, v); });
                invalidateEffectiveData();
              }}
              onReset={() => { if (confirm("Reset all visa overrides?")) { resetSource("visas"); invalidateEffectiveData(); } }}
              exportFilename="visas.json"
              label="visas"
            />
          </div>
        </div>

        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-surface-3 bg-surface-1">
                <th className="px-3 py-2 text-left text-text-tertiary">Country</th>
                <th className="px-3 py-2 text-left text-text-tertiary">Passport</th>
                <th className="px-3 py-2 text-left text-text-tertiary">Type</th>
                <th className="px-3 py-2 text-right text-text-tertiary">Fee</th>
                <th className="px-3 py-2 text-right text-text-tertiary">Max Stay</th>
                <th className="px-3 py-2 text-center text-text-tertiary">Multi-entry</th>
                <th className="px-3 py-2 text-center text-text-tertiary">{/* P1-16 revert */}</th>
              </tr>
            </thead>
            <tbody>
              {data.visas.map((v) => {
                const modified = !!overrides[v.visa_id];
                const isAdded = !VISAS.some((x) => x.visa_id === v.visa_id);
                return (
                  <tr key={v.visa_id} className={cn("border-b border-surface-3", isAdded && "bg-emerald-50/50 dark:bg-emerald-950/20", !isAdded && modified && "bg-amber-50/50 dark:bg-amber-950/20")}>
                    <td className="px-3 py-2 text-text-primary">{countryFlag(v.country_code)} {countryName(v.country_code)} <span className="text-text-tertiary font-mono">({v.country_code})</span></td>
                    <td className="px-3 py-2 text-text-secondary">{v.passport_nationality}</td>
                    <td className="px-3 py-2">
                      <select
                        value={v.visa_type}
                        onChange={(e) => setVisaOverride(v.visa_id, { visa_type: e.target.value as any })}
                        className="text-xs border border-surface-3 rounded bg-surface-0 text-text-primary px-1 py-0.5"
                      >
                        {VISA_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-text-primary">
                      <input type="number" value={v.fee_usd} onChange={(e) => setVisaOverride(v.visa_id, { fee_usd: Number(e.target.value) })} className="w-16 text-right font-mono text-xs border border-surface-3 rounded px-1 py-0.5 bg-surface-0 text-text-primary" />
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-text-secondary">
                      <input type="number" value={v.max_stay_days} onChange={(e) => setVisaOverride(v.visa_id, { max_stay_days: Number(e.target.value) })} className="w-14 text-right font-mono text-xs border border-surface-3 rounded px-1 py-0.5 bg-surface-0 text-text-primary" />d
                    </td>
                    <td className="px-3 py-2 text-center">
                      <input type="checkbox" checked={v.multiple_entry} onChange={(e) => setVisaOverride(v.visa_id, { multiple_entry: e.target.checked })} className="accent-rose-500" aria-label={`Multiple entry for ${countryName(v.country_code)}`} />
                    </td>
                    <td className="px-3 py-2 text-center">
                      {/* P1-16: per-row revert button */}
                      {modified && <button onClick={() => { clearVisaOverride(v.visa_id); invalidateEffectiveData(); }} className="text-text-muted hover:text-rose-600 text-xs">revert</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* task2-data-entry: Add Visa dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Visa Requirement</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label htmlFor="v-id">Visa ID (format CC-PASSPORT-TYPE)</Label>
              <Input id="v-id" value={fVisaId} onChange={(e) => setFVisaId(e.target.value.toUpperCase())} placeholder="TH-EU-VISA_FREE" className="mt-1 font-mono" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="v-country">Country Code</Label>
                <Select value={fCountry} onValueChange={(v) => setFCountry(v as CountryCode)}>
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
                <Label htmlFor="v-passport">Passport Nationality</Label>
                <Input id="v-passport" value={fPassport} onChange={(e) => setFPassport(e.target.value.toUpperCase())} placeholder="EU" className="mt-1 font-mono" />
              </div>
            </div>
            <div>
              <Label htmlFor="v-type">Visa Type</Label>
              <Select value={fType} onValueChange={(v) => setFType(v as VisaType)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {VISA_TYPES.map((t) => <SelectItem key={t} value={t}>{t.replace(/_/g, " ")}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label htmlFor="v-fee">Fee (USD)</Label>
                <Input id="v-fee" type="number" min={0} value={fFee} onChange={(e) => setFFee(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="v-stay">Max Stay (days)</Label>
                <Input id="v-stay" type="number" min={0} value={fMaxStay} onChange={(e) => setFMaxStay(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="v-proc">Processing (days)</Label>
                <Input id="v-proc" type="number" min={0} value={fProcDays} onChange={(e) => setFProcDays(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="v-multi" checked={fMulti} onCheckedChange={(v) => setFMulti(Boolean(v))} />
              <Label htmlFor="v-multi" className="cursor-pointer">Multiple Entry</Label>
            </div>
            <p className="text-xs text-text-tertiary">
              New visas default to extendable=false, extension_days=null.
            </p>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleAddVisa} className="brand-gradient text-white border-0">Add Visa</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
