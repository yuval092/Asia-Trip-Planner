"use client";

import { useUIStore } from "@/stores/uiStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { countryFlag, countryName } from "@/lib/utils/format";
import { Search, Eye, EyeOff, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useState, useMemo } from "react";
import { motion } from "framer-motion";

export function RegionsBrowserView() {
  const openRegionDetail = useUIStore((s) => s.openRegionDetail);
  const toggleRegionHidden = useUIStore((s) => s.toggleRegionHidden);
  const hiddenRegions = useUIStore((s) => s.hiddenRegions);
  const setView = useUIStore((s) => s.setView);
  const [search, setSearch] = useState("");
  const [countryFilter, setCountryFilter] = useState<string | null>(null);

  const data = getEffectiveDataBundle();

  // Group regions by country
  const byCountry = useMemo(() => {
    const map = new Map<string, typeof REGION_LIST>();
    for (const r of REGION_LIST) {
      const list = map.get(r.country_code) || [];
      list.push(r);
      map.set(r.country_code, list);
    }
    return Array.from(map.entries()).sort((a, b) => countryName(a[0]).localeCompare(countryName(b[0])));
  }, []);

  const filtered = useMemo(() => {
    if (!search && !countryFilter) return byCountry;
    const q = search.toLowerCase();
    return byCountry
      .filter(([cc]) => !countryFilter || cc === countryFilter)
      .map(([cc, regions]) => [cc, regions.filter((r) =>
        !q ||
        r.region_name.toLowerCase().includes(q) ||
        r.region_id.toLowerCase().includes(q) ||
        countryName(cc).toLowerCase().includes(q) ||
        (r as any).emoji?.includes(q)
      )] as [string, typeof REGION_LIST])
      .filter(([, regions]) => regions.length > 0);
  }, [byCountry, search, countryFilter]);

  const totalRegions = REGION_LIST.length;
  const hiddenCount = hiddenRegions.size;

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-heading text-xl font-bold text-text-primary">Regions Browser</h2>
            <p className="text-sm text-text-secondary">{totalRegions} regions across {byCountry.length} countries · {hiddenCount} hidden</p>
          </div>
          {hiddenCount > 0 && (
            <Button variant="outline" size="sm" onClick={() => useUIStore.getState().clearHiddenRegions()}>
              <Eye className="w-3.5 h-3.5 mr-1" /> Show All Hidden
            </Button>
          )}
        </div>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-tertiary" />
          <Input
            placeholder="Search regions, countries, or emojis…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-8"
          />
        </div>

        {/* Country filter chips */}
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setCountryFilter(null)}
            className={cn(
              "px-2.5 py-1 text-xs rounded-full transition-colors font-medium",
              !countryFilter ? "brand-gradient text-white" : "bg-surface-2 text-text-secondary hover:bg-surface-3",
            )}
          >
            All
          </button>
          {byCountry.map(([cc]) => (
            <button
              key={cc}
              onClick={() => setCountryFilter(cc)}
              className={cn(
                "px-2.5 py-1 text-xs rounded-full transition-colors font-medium flex items-center gap-1",
                countryFilter === cc ? "brand-gradient text-white" : "bg-surface-2 text-text-secondary hover:bg-surface-3",
              )}
            >
              {countryFlag(cc)} {cc}
            </button>
          ))}
        </div>

        {/* Region cards grouped by country */}
        {filtered.map(([cc, regions]) => (
          <div key={cc} className="space-y-2">
            <h3 className="font-heading font-bold text-text-primary text-lg flex items-center gap-2 sticky top-0 bg-app py-2 z-10">
              {countryFlag(cc)} {countryName(cc)}
              <span className="text-xs font-normal text-text-tertiary">({regions.length})</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {regions.map((region) => {
                const isHidden = hiddenRegions.has(region.region_id);
                
                const emoji = region.emoji || "📍";
                return (
                  <motion.div
                    key={region.region_id}
                    whileHover={{ y: -2 }}
                    className={cn(
                      "bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden cursor-pointer group transition-shadow hover:shadow-md",
                      isHidden && "opacity-50",
                    )}
                    onClick={() => openRegionDetail(region.region_id)}
                  >
                    {/* Card header with gradient and emoji */}
                    <div className="h-20 brand-gradient-soft flex items-center justify-between p-3 relative overflow-hidden">
                      <div className="text-4xl drop-shadow">{emoji}</div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-2xl">{countryFlag(cc)}</span>
                        {isHidden && <Badge className="bg-slate-400 text-white text-[9px]">Hidden</Badge>}
                      </div>
                    </div>
                    {/* Card body */}
                    <div className="p-3">
                      <div className="font-semibold text-text-primary text-sm leading-tight">{region.region_name}</div>
                      <div className="text-[10px] text-text-tertiary font-mono mb-2">{region.region_id}</div>
                      <div className="flex flex-wrap gap-1 mb-2">
                        {region.peak_months.slice(0, 4).map((m) => (
                          <Badge key={m} className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-[9px]">
                            {["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][m-1]}
                          </Badge>
                        ))}
                      </div>
                      <div className="text-[10px] text-text-secondary line-clamp-2 mb-2">{region.attractions}</div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono text-text-tertiary">${region.daily_budget_usd[0]}–${region.daily_budget_usd[1]}/d</span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={(e) => { e.stopPropagation(); toggleRegionHidden(region.region_id); }}
                            className="p-1 rounded hover:bg-surface-2 text-text-muted hover:text-text-primary"
                            title={isHidden ? "Show region" : "Hide region"}
                          >
                            {isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); openRegionDetail(region.region_id); }}
                            className="p-1 rounded hover:bg-surface-2 text-text-muted hover:text-text-primary"
                            title="View details"
                          >
                            <MapPin className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="text-center py-16">
            <div className="text-5xl mb-4">🔍</div>
            <p className="text-text-secondary">No regions found matching your search.</p>
          </div>
        )}
      </div>
    </div>
  );
}
