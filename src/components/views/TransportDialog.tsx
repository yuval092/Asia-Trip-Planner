"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { findTransportCost } from "@/lib/engine/scoring";
import { countryFlag, countryName, formatCost, formatDuration } from "@/lib/utils/format";
import { ArrowRight, Info, TrendingDown } from "lucide-react";

// ───────────────────────────────────────────────────────────────────────────
// TransportDialog (v6 — cost-based model)
// Shows the transport cost between two regions. The v6 transport model is
// cost-based: each region pair has a single cost, duration, and score.
// If no direct route exists, the dialog shows the cheapest chained route.
// ───────────────────────────────────────────────────────────────────────────

interface TransportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fromRegionId: string | null;
  toRegionId: string | null;
}

export function TransportDialog({
  open,
  onOpenChange,
  fromRegionId,
  toRegionId,
}: TransportDialogProps) {
  const data = getEffectiveDataBundle();

  const fromRegion = fromRegionId ? data.regions[fromRegionId] : null;
  const toRegion = toRegionId ? data.regions[toRegionId] : null;

  // Find direct cost (either direction) — uses the effective data bundle so
  // user overrides are reflected.
  const directCost = (() => {
    if (!fromRegionId || !toRegionId) return null;
    return (
      data.transportCosts.find((t) => t.from_region === fromRegionId && t.to_region === toRegionId) ||
      data.transportCosts.find((t) => t.from_region === toRegionId && t.to_region === fromRegionId) ||
      null
    );
  })();

  // Also find chained cost if direct doesn't exist
  const chainedResult = !directCost && fromRegionId && toRegionId
    ? findTransportCost(data, fromRegionId, toRegionId)
    : null;

  const cost = directCost || (chainedResult as any) || null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="text-xl">🛣️</span>
            Transport Cost
          </DialogTitle>
          <DialogDescription>
            The estimated lowest-cost travel between these two regions. The score factors in both cost and duration.
          </DialogDescription>
        </DialogHeader>

        {/* From → To header */}
        {fromRegion && toRegion && (
          <div className="flex items-center gap-2 rounded-lg border border-surface-3 bg-surface-1 p-3">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span className="text-xl">{fromRegion.emoji}</span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-text-primary truncate">
                  {fromRegion.region_name}
                </div>
                <div className="text-[10px] text-text-tertiary">
                  {countryFlag(fromRegion.country_code)} {countryName(fromRegion.country_code)}
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-text-tertiary shrink-0" />
            <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
              <div className="min-w-0 text-right">
                <div className="text-sm font-semibold text-text-primary truncate">
                  {toRegion.region_name}
                </div>
                <div className="text-[10px] text-text-tertiary">
                  {countryFlag(toRegion.country_code)} {countryName(toRegion.country_code)}
                </div>
              </div>
              <span className="text-xl">{toRegion.emoji}</span>
            </div>
          </div>
        )}

        {/* Cost display */}
        <div className="space-y-2">
          {cost ? (
            <div className="rounded-lg border border-surface-3 bg-surface-0 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">Cost</div>
                  <div className="font-mono text-2xl font-bold text-text-primary">{formatCost(cost.cost_usd)}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">Duration</div>
                  <div className="font-mono text-lg font-semibold text-text-primary">{formatDuration(cost.duration_hours)}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">Score</div>
                  <div className={`font-mono text-lg font-bold ${
                    cost.score >= 0.7 ? "text-emerald-600" : cost.score >= 0.4 ? "text-amber-600" : "text-rose-600"
                  }`}>
                    {Math.round(cost.score * 100)}
                  </div>
                </div>
              </div>

              {/* Score bar */}
              <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${cost.score * 100}%`,
                    backgroundColor: cost.score >= 0.7 ? "#10b981" : cost.score >= 0.4 ? "#f59e0b" : "#ef4444",
                  }}
                />
              </div>

              {/* Chained route badge */}
              {!directCost && (cost as any).notes?.includes("Chained") && (
                <Badge variant="outline" className="text-[9px]">
                  <TrendingDown className="w-2.5 h-2.5 mr-1" /> Chained route (indirect)
                </Badge>
              )}

              {/* Notes */}
              {cost.notes && (
                <p className="text-[11px] text-text-secondary italic leading-snug">
                  {cost.notes}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-surface-3 p-6 text-center">
              <Info className="w-5 h-5 mx-auto text-text-tertiary mb-2" />
              <p className="text-sm text-text-secondary">No transport route found</p>
              <p className="text-xs text-text-tertiary mt-1">
                No direct or chained route exists between these regions. Consider
                adding an intermediate region or defining a transport cost.
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
