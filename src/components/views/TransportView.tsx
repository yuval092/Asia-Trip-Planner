"use client";

import { useItineraryStore } from "@/stores/itineraryStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { findTransportCost } from "@/lib/engine/scoring";
import { formatCost, formatDuration, countryFlag } from "@/lib/utils/format";
import { Badge } from "@/components/ui/badge";
import { Bus, CalendarClock, MapPin, DollarSign } from "lucide-react";

/**
 * v6 TransportView — cost-based model.
 *
 * Renders each transport leg between consecutive visits as a cost +
 * duration summary (no transport type distinction). The header shows
 * the total transport cost and total transit time.
 */
export function TransportView() {
  const visits = useItineraryStore((s) => s.visits);
  const data = getEffectiveDataBundle();

  if (visits.length < 2) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="text-center max-w-md">
          <div className="text-5xl mb-4">💸</div>
          <h2 className="font-heading text-2xl font-bold text-text-primary mb-2">No transport legs yet</h2>
          <p className="text-text-secondary">Add at least 2 regions to your itinerary to see transport costs.</p>
        </div>
      </div>
    );
  }

  const legs: Array<{
    from: typeof REGION_LIST[0];
    to: typeof REGION_LIST[0];
    cost?: ReturnType<typeof findTransportCost>;
  }> = [];

  for (let i = 0; i < visits.length - 1; i++) {
    const from = data.regions[visits[i].region_id];
    const to = data.regions[visits[i + 1].region_id];
    if (!from || !to) continue;
    const cost = findTransportCost(data, from.region_id, to.region_id);
    legs.push({ from, to, cost });
  }

  const totalCost = legs.reduce((s, l) => s + (l.cost?.cost_usd ?? 0), 0);
  const totalDuration = legs.reduce((s, l) => s + (l.cost?.duration_hours ?? 0), 0);
  const avgScore = legs.length > 0
    ? legs.reduce((s, l) => s + (l.cost?.score ?? 0), 0) / legs.length
    : 0;
  const chainedLegs = legs.filter((l) => l.cost?.notes?.startsWith("Chained route")).length;
  const missingLegs = legs.filter((l) => !l.cost).length;

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard icon={<Bus className="w-4 h-4" />} label="Legs" value={String(legs.length)} />
          <StatCard icon={<DollarSign className="w-4 h-4" />} label="Total cost" value={formatCost(totalCost)} />
          <StatCard icon={<CalendarClock className="w-4 h-4" />} label="Transit time" value={formatDuration(totalDuration)} />
          <StatCard icon={<MapPin className="w-4 h-4" />} label="Avg score" value={`${Math.round(avgScore * 100)}`} />
        </div>

        {/* Legs */}
        <div className="space-y-3">
          {legs.map((leg, idx) => (
            <div key={idx} className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden">
              <div className="p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{countryFlag(leg.from.country_code)}</span>
                    <span className="font-semibold text-text-primary text-sm">{leg.from.region_name}</span>
                  </div>
                  <div className="flex-1 flex items-center gap-2">
                    <div className="flex-1 h-px bg-surface-3" />
                    {leg.cost ? (
                      <span className="text-xs font-medium text-text-tertiary">
                        💸 {formatDuration(leg.cost.duration_hours)} · {formatCost(leg.cost.cost_usd)}
                      </span>
                    ) : (
                      <span className="text-xs text-text-muted">no route</span>
                    )}
                    <div className="flex-1 h-px bg-surface-3" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{countryFlag(leg.to.country_code)}</span>
                    <span className="font-semibold text-text-primary text-sm">{leg.to.region_name}</span>
                  </div>
                </div>

                {leg.cost ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <Field label="Cost" value={formatCost(leg.cost.cost_usd)} />
                    <Field label="Duration" value={formatDuration(leg.cost.duration_hours)} />
                    <Field label="Score" value={`${Math.round(leg.cost.score * 100)}/100`} />
                    <Field label="Cost per hour" value={leg.cost.duration_hours > 0 ? formatCost(leg.cost.cost_usd / leg.cost.duration_hours) : "—"} />
                    {leg.cost.notes?.startsWith("Chained route") && (
                      <div className="col-span-full text-[11px] text-amber-700 dark:text-amber-300 italic">
                        ⛓ {leg.cost.notes}
                      </div>
                    )}
                    {!leg.cost.notes?.startsWith("Chained route") && leg.cost.notes && (
                      <div className="col-span-full text-[11px] text-text-tertiary italic">
                        {leg.cost.notes}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-amber-600 p-2 rounded bg-amber-50 dark:bg-amber-950/30">
                    No direct or chained transport cost found. Consider adding one in the Transport Costs data editor.
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Cost breakdown */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3">Cost Breakdown</h3>
          <div className="space-y-2">
            {legs.map((leg, idx) => (
              <div key={idx} className="flex items-center gap-2 text-xs">
                <span className="font-mono text-text-tertiary w-6">{idx + 1}.</span>
                <span className="text-text-secondary flex-1">
                  {leg.from.region_id} → {leg.to.region_id}
                </span>
                {leg.cost ? (
                  <>
                    <span className="font-mono text-text-primary">{formatCost(leg.cost.cost_usd)}</span>
                    <span className="text-text-tertiary w-20 text-right">{formatDuration(leg.cost.duration_hours)}</span>
                    <div className="w-16 h-1.5 rounded-full bg-surface-2 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.round(leg.cost.score * 100)}%`,
                          backgroundColor: leg.cost.score >= 0.6 ? "#10b981" : leg.cost.score >= 0.3 ? "#f59e0b" : "#ef4444",
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <span className="text-rose-500 italic">missing</span>
                )}
              </div>
            ))}
            <div className="border-t border-surface-3 mt-2 pt-2 flex items-center gap-2 text-xs font-semibold">
              <span className="font-mono text-text-tertiary w-6">Σ</span>
              <span className="text-text-secondary flex-1">Total transport cost</span>
              <span className="font-mono text-text-primary">{formatCost(totalCost)}</span>
              <span className="text-text-tertiary w-20 text-right">{formatDuration(totalDuration)}</span>
              <span className="w-16" />
            </div>
          </div>
        </div>

        {chainedLegs > 0 && (
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-3 text-xs text-amber-700 dark:text-amber-300">
            ⛓ {chainedLegs} leg{chainedLegs > 1 ? "s" : ""} use chained routes (A→C→B). Define a direct pair in the Transport Costs editor to potentially lower the cost.
          </div>
        )}

        {missingLegs > 0 && (
          <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-xl p-3 text-xs text-rose-700 dark:text-rose-300">
            ⚠ {missingLegs} leg{missingLegs > 1 ? "s have" : " has"} no transport cost data. Add a direct pair or intermediate region to enable scoring.
          </div>
        )}

        <Badge variant="outline" className="text-[10px]">
          v6 cost-based model · no transport type distinction
        </Badge>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-3">
      <div className="flex items-center gap-1.5 text-text-tertiary mb-1">{icon}<span className="text-[10px] uppercase tracking-wider font-semibold">{label}</span></div>
      <div className="font-mono font-bold text-text-primary text-lg">{value}</div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">{label}</div>
      <div className="font-medium text-text-primary">{value}</div>
    </div>
  );
}
