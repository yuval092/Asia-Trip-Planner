"use client";

import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { getEffectiveDataBundle, invalidateEffectiveData } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { countryFlag, countryName } from "@/lib/utils/format";
import { JsonImportExport } from "./JsonImportExport";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useState, useMemo } from "react";

export function HealthDataEditor() {
  const data = getEffectiveDataBundle();
  const [search, setSearch] = useState("");
  const [selectedRegion, setSelectedRegion] = useState<string>(REGION_LIST[0]?.region_id || "");

  const filtered = useMemo(() => {
    if (!search) return REGION_LIST;
    const q = search.toLowerCase();
    return REGION_LIST.filter(r =>
      r.region_name.toLowerCase().includes(q) ||
      r.region_id.toLowerCase().includes(q) ||
      countryName(r.country_code).toLowerCase().includes(q)
    );
  }, [search]);

  const region = data.regions[selectedRegion];

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        <p className="text-sm text-text-secondary">Health data for {REGION_LIST.length} regions across 15 countries.</p>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-tertiary" />
          <Input placeholder="Search regions…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 pl-8" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Region list */}
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-3 max-h-[600px] overflow-y-auto">
            {filtered.map((r) => (
              <button
                key={r.region_id}
                onClick={() => setSelectedRegion(r.region_id)}
                className={cn(
                  "w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors mb-0.5",
                  selectedRegion === r.region_id ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold" : "hover:bg-surface-2 text-text-secondary",
                )}
              >
                <span>{countryFlag(r.country_code)}</span>
                <span className="truncate">{r.region_name}</span>
              </button>
            ))}
          </div>

          {/* Region health data */}
          <div className="lg:col-span-2 bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4 space-y-4">
            {region && (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{region.emoji}</span>
                  <div>
                    <h3 className="font-heading font-bold text-text-primary">{countryFlag(region.country_code)} {region.region_name}</h3>
                    <div className="text-xs text-text-tertiary font-mono">{region.region_id}</div>
                  </div>
                </div>

                {/* Health risk score (0=safe, 1=risky) */}
                <div>
                  <label className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">Health Risk Score (0=safe, 1=risky)</label>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={region.health_risk_score}
                      onChange={(e) => {
                        useDataOverridesStore.getState().setRegionOverride(region.region_id, { health_risk_score: Number(e.target.value) });
                        invalidateEffectiveData();
                      }}
                      className="flex-1 accent-rose-500"
                    />
                    <span className="font-mono text-sm font-semibold w-12 text-right">
                      {Math.round(region.health_risk_score * 100)}
                    </span>
                  </div>
                </div>

                {/* Health safety score (0=risky, 1=safe) */}
                {typeof region.health_score === "number" && (
                  <div>
                    <label className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">Health Safety Score (0=risky, 1=safe)</label>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={region.health_score}
                        onChange={(e) => {
                          useDataOverridesStore.getState().setRegionOverride(region.region_id, { health_score: Number(e.target.value) });
                          invalidateEffectiveData();
                        }}
                        className="flex-1 accent-emerald-500"
                      />
                      <span className="font-mono text-sm font-semibold w-12 text-right">
                        {Math.round(region.health_score * 100)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Health description */}
                {region.health_description && (
                  <div>
                    <label className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">Description</label>
                    <p className="text-sm text-text-secondary mt-1">{region.health_description}</p>
                  </div>
                )}

                {/* Health risks */}
                {region.health_risks && region.health_risks.length > 0 && (
                  <div>
                    <label className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">Risks</label>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {region.health_risks.map((risk, i) => (
                        <Badge key={i} className="bg-rose-100 text-rose-700 text-[10px]">{risk}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Vaccinations */}
                {region.vaccinations_recommended && region.vaccinations_recommended.length > 0 && (
                  <div>
                    <label className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">Vaccinations</label>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {region.vaccinations_recommended.map((vac, i) => (
                        <Badge key={i} className="bg-cyan-100 text-cyan-700 text-[10px]">{vac}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Destinations */}
                <div>
                  <label className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">Destinations</label>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {region.destinations?.map((d, i) => (
                      <Badge key={i} variant="outline" className="text-[10px]">{d}</Badge>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
