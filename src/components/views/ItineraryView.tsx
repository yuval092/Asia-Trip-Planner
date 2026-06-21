"use client";

import { useItineraryStore } from "@/stores/itineraryStore";
import { useUIStore } from "@/stores/uiStore";
import { useScoreStore } from "@/stores/scoreStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { findTransportCost } from "@/lib/engine/scoring";
import { formatCost, countryFlag } from "@/lib/utils/format";
import { parseISO, addDays } from "@/lib/utils/date"; // P1-3
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, ChevronUp, ChevronDown, Trash2, Copy, ArrowUp, ArrowDown, Shuffle, Route as RouteIcon, Calendar, Share2, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { toast } from "sonner";
import { useState, Fragment } from "react";
import { saveTripToCloud, createShareLink } from "@/lib/api";
import { AddRegionDialog } from "./AddRegionDialog";
import { TransportDialog } from "./TransportDialog";

export function ItineraryView() {
  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const setStartDate = useItineraryStore((s) => s.setStartDate);
  const moveVisit = useItineraryStore((s) => s.moveVisit);
  const addVisit = useItineraryStore((s) => s.addVisit);
  const removeVisit = useItineraryStore((s) => s.removeVisit);
  const duplicateVisit = useItineraryStore((s) => s.duplicateVisit);
  const setVisitDuration = useItineraryStore((s) => s.setVisitDuration);
  const setVisitGap = useItineraryStore((s) => s.setVisitGap);
  const insertVisitAtIndex = useItineraryStore((s) => s.insertVisitAtIndex);
  const autoOrderByGeography = useItineraryStore((s) => s.autoOrderByGeography);
  const autoOrderByWeather = useItineraryStore((s) => s.autoOrderByWeather);
  const autoOrderByFestival = useItineraryStore((s) => s.autoOrderByFestival);
  const reverseOrder = useItineraryStore((s) => s.reverseOrder);
  const setView = useUIStore((s) => s.setView);

  // ── Dialog state ──────────────────────────────────────────────────────
  // AddRegionDialog: insertIndex === null means "append to end".
  // TransportDialog: stores from/to region ids of the leg the user clicked.
  const [addRegionOpen, setAddRegionOpen] = useState(false);
  const [addRegionInsertAt, setAddRegionInsertAt] = useState<number | null>(null);
  const [transportOpen, setTransportOpen] = useState(false);
  const [transportDialogLeg, setTransportDialogLeg] = useState<{ from: string; to: string } | null>(null);

  function openAddRegion(insertIndex: number | null) {
    setAddRegionInsertAt(insertIndex);
    setAddRegionOpen(true);
  }

  function openTransport(fromRegionId: string, toRegionId: string) {
    setTransportDialogLeg({ from: fromRegionId, to: toRegionId });
    setTransportOpen(true);
  }

  // Called by AddRegionDialog when the user confirms. Routes the request to
  // the right store action and (for inserts) sets the gap_days_before field
  // on the freshly-inserted visit.
  function handleAddRegion(regionId: string, durationDays: number, gapDaysBefore: number) {
    if (addRegionInsertAt === null) {
      addVisit(regionId, durationDays);
    } else {
      insertVisitAtIndex(regionId, addRegionInsertAt, durationDays);
      if (gapDaysBefore > 0) {
        const inserted = useItineraryStore.getState().visits[addRegionInsertAt];
        if (inserted) setVisitGap(inserted.visit_id, gapDaysBefore);
      }
    }
  }

  const result = useScoreStore((s) => s.result);
  const totalDays = visits.reduce((s, v) => s + v.duration_days + v.gap_days_before, 0);
  const countries = new Set(visits.map((v) => v.region_id.split("-")[0])).size;

  const data = getEffectiveDataBundle();

  // v4.0 Pillar 2: persist the itinerary to the cloud, then create a share
  // link and copy `/?share=CODE` to the clipboard.
  const [isSharing, setIsSharing] = useState(false);
  async function handleShare() {
    if (visits.length === 0) {
      toast.error("Add at least one region before sharing.");
      return;
    }
    setIsSharing(true);
    const toastId = toast.loading("Saving itinerary to cloud…");
    try {
      const trip = await saveTripToCloud(
        visits,
        tripStartDate,
        useItineraryStore.getState().settings,
        `Shared Itinerary ${new Date().toISOString().split("T")[0]}`,
      );
      toast.loading("Generating share link…", { id: toastId });
      const { shortCode } = await createShareLink(trip.id);
      const shareUrl = `${window.location.origin}/?share=${shortCode}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast.success("Share link copied to clipboard", {
          id: toastId,
          description: shareUrl,
          duration: 8000,
        });
      } catch {
        // Clipboard API can fail in non-secure contexts; fall back to a toast.
        toast.success("Share link ready (copy manually)", {
          id: toastId,
          description: shareUrl,
          duration: 12000,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error("Failed to create share link", { id: toastId, description: msg });
    } finally {
      setIsSharing(false);
    }
  }

  function getTransportLeg(fromId: string, toId: string) {
    return findTransportCost(data, fromId, toId);
  }

  if (visits.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="text-center max-w-md">
          <div className="text-5xl mb-4">🗺️ 🧭 📍</div>
          <h2 className="font-heading text-2xl font-bold text-text-primary mb-2">Your itinerary is empty</h2>
          <p className="text-text-secondary mb-6">
            Add a region via the dropdown picker, click a pin on the map, or load an example itinerary to explore.
          </p>
          <div className="flex items-center justify-center gap-2">
            <Button onClick={() => openAddRegion(null)} className="brand-gradient text-white border-0">
              <Plus className="w-4 h-4 mr-2" /> Add Region
            </Button>
            <Button variant="outline" onClick={() => setView("map")}>
              <MapPin className="w-4 h-4 mr-1.5" /> Open Map
            </Button>
            <Button variant="outline" onClick={() => setView("examples")}>
              📚 Load Example
            </Button>
          </div>
        </div>
        <AddRegionDialog
          open={addRegionOpen}
          onOpenChange={setAddRegionOpen}
          onAdd={handleAddRegion}
          insertIndex={addRegionInsertAt}
        />
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Summary bar */}
        <div className="flex flex-wrap items-center gap-3 p-4 bg-surface-0 rounded-xl border border-surface-3 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold font-heading text-text-primary">{visits.length}</span>
            <span className="text-sm text-text-tertiary">stops</span>
          </div>
          <Sep />
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold font-heading text-text-primary">{totalDays}</span>
            <span className="text-sm text-text-tertiary">days</span>
          </div>
          <Sep />
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold font-heading text-text-primary">{countries}</span>
            <span className="text-sm text-text-tertiary">countries</span>
          </div>
          <Sep />
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold font-heading text-text-primary">{formatCost(result.auxiliary.total_estimated_cost_usd)}</span>
            <span className="text-sm text-text-tertiary">total</span>
          </div>
          <Sep />
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-text-tertiary" />
            <input
              type="date"
              value={tripStartDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 text-xs border border-surface-3 rounded px-2 bg-surface-0 text-text-primary"
            />
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={autoOrderByGeography} title="Auto-order by geography">
              <RouteIcon className="w-3.5 h-3.5 mr-1" /> Geo
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={autoOrderByWeather} title="Auto-order by weather">
              <Calendar className="w-3.5 h-3.5 mr-1" /> Weather
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={autoOrderByFestival} title="Auto-order by festival">
              🎉 Festival
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={reverseOrder} title="Reverse order">
              <Shuffle className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Itinerary table */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-3 bg-surface-1">
                  <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-tertiary w-10">#</th>
                  <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-tertiary">Region</th>
                  <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-tertiary">Dates</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-text-tertiary w-20">Days</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-text-tertiary w-24">Cost</th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-text-tertiary w-20">Order</th>
                </tr>
              </thead>
              <tbody>
                {visits.map((visit, idx) => {
                  const region = data.regions[visit.region_id];
                  if (!region) return null;
                  const cost = (region.daily_budget_usd[0] + region.daily_budget_usd[1]) / 2 * visit.duration_days;
                  // P1-3: use parseISO to avoid UTC/local timezone mismatch
                  const startDate = parseISO(visit.start_date || tripStartDate);
                  const endDate = addDays(startDate, visit.duration_days - 1);
                  const dateStr = `${startDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}–${endDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
                  const isBlocked = result.blockViolations.some((v) => v.affected_visit_ids.includes(visit.visit_id));
                  const hasWarning = result.warnings.some((v) => v.affected_visit_ids.includes(visit.visit_id));
                  const transportLeg = idx < visits.length - 1 ? getTransportLeg(visit.region_id, visits[idx + 1].region_id) : null;

                  return (
                    <Fragment key={visit.visit_id}>
                      <ContextMenu>
                        <ContextMenuTrigger asChild>
                          <tr
                            role="button"
                            tabIndex={0}
                            className={cn(
                              "border-b border-surface-3 hover:bg-surface-1 cursor-pointer transition-colors group",
                              isBlocked && "bg-rose-50 dark:bg-rose-950/20",
                              hasWarning && !isBlocked && "bg-amber-50 dark:bg-amber-950/20",
                            )}
                            onClick={() => useUIStore.getState().openRegionPanel(visit.region_id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                useUIStore.getState().openRegionPanel(visit.region_id);
                              }
                            }}
                          >
                            <td className="px-3 py-3 text-text-tertiary font-mono text-xs">{idx + 1}</td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2">
                                <span className="text-lg">{region.emoji || "📍"}</span>
                                <div>
                                  <div className="font-semibold text-text-primary">{region.region_name}</div>
                                  <div className="text-[11px] text-text-tertiary font-mono">{region.region_id}</div>
                                </div>
                                {isBlocked && <Badge variant="destructive" className="text-[9px] h-4 px-1">BLOCK</Badge>}
                                {hasWarning && !isBlocked && <Badge className="text-[9px] h-4 px-1 bg-amber-100 text-amber-700">WARN</Badge>}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-text-secondary text-xs">{dateStr}</td>
                            <td className="px-3 py-3 text-right">
                              <DurationEditor value={visit.duration_days} onChange={(d) => setVisitDuration(visit.visit_id, d)} />
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-text-primary">{formatCost(cost)}</td>
                            <td className="px-3 py-3">
                              <div className="flex items-center justify-center gap-0.5">
                                <button
                                  onClick={(e) => { e.stopPropagation(); moveVisit(visit.visit_id, "up"); }}
                                  disabled={idx === 0}
                                  className="p-1 rounded hover:bg-surface-2 text-text-tertiary hover:text-text-primary disabled:opacity-30 disabled:cursor-not-allowed"
                                  title="Move up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); moveVisit(visit.visit_id, "down"); }}
                                  disabled={idx === visits.length - 1}
                                  className="p-1 rounded hover:bg-surface-2 text-text-tertiary hover:text-text-primary disabled:opacity-30 disabled:cursor-not-allowed"
                                  title="Move down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        </ContextMenuTrigger>
                        <ContextMenuContent>
                          <ContextMenuItem onClick={() => useUIStore.getState().openRegionPanel(visit.region_id)}>
                            View details
                          </ContextMenuItem>
                          <ContextMenuItem onClick={() => openAddRegion(idx + 1)}>
                            <Plus className="w-3.5 h-3.5 mr-2" /> Insert region after…
                          </ContextMenuItem>
                          {idx < visits.length - 1 && (
                            <ContextMenuItem onClick={() => openTransport(visit.region_id, visits[idx + 1].region_id)}>
                              🛣️ View transport options…
                            </ContextMenuItem>
                          )}
                          <ContextMenuSeparator />
                          <ContextMenuItem onClick={() => duplicateVisit(visit.visit_id)}>
                            <Copy className="w-3.5 h-3.5 mr-2" /> Duplicate
                          </ContextMenuItem>
                          <ContextMenuItem onClick={() => moveVisit(visit.visit_id, "up")} disabled={idx === 0}>
                            <ChevronUp className="w-3.5 h-3.5 mr-2" /> Move up
                          </ContextMenuItem>
                          <ContextMenuItem onClick={() => moveVisit(visit.visit_id, "down")} disabled={idx === visits.length - 1}>
                            <ChevronDown className="w-3.5 h-3.5 mr-2" /> Move down
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                          <ContextMenuItem onClick={() => removeVisit(visit.visit_id)} className="text-rose-600">
                            <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>

                      {/* Inter-visit row — always rendered between two
                          consecutive visits. Shows transport leg (if any),
                          a "Routes" button to view all transport options,
                          and an "Insert" button to splice in a new region
                          at this position. */}
                      {idx < visits.length - 1 && (
                        <tr className="border-b border-surface-3 bg-surface-1">
                          <td colSpan={6} className="px-3 py-1.5">
                            <div className="flex items-center gap-2 text-xs">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openAddRegion(idx + 1);
                                }}
                                className="inline-flex items-center gap-1 h-6 px-2 rounded text-[11px] text-text-secondary hover:bg-surface-2 hover:text-text-primary transition-colors border border-dashed border-surface-3"
                                title="Insert a region here"
                              >
                                <Plus className="w-3 h-3" /> Insert
                              </button>
                              <span className="text-surface-3">|</span>
                              {transportLeg ? (
                                <div className="flex items-center gap-2 text-text-tertiary flex-1 min-w-0">
                                  <span
                                    className="inline-flex w-5 h-5 rounded-full items-center justify-center text-[10px] shrink-0 bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold"
                                  >
                                    💸
                                  </span>
                                  <span className="font-medium truncate">
                                    {formatCost(transportLeg.cost_usd)}
                                  </span>
                                  <span className="hidden sm:inline">·</span>
                                  <span className="hidden sm:inline">{Math.round(transportLeg.duration_hours)}h</span>
                                  <span className="hidden sm:inline">·</span>
                                  <span className="hidden sm:inline font-mono text-[10px]">
                                    score {Math.round(transportLeg.score * 100)}
                                  </span>
                                  {transportLeg.notes?.startsWith("Chained route") && (
                                    <Badge variant="outline" className="text-[9px] h-4 px-1">⛓ chained</Badge>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs text-text-tertiary italic flex-1">
                                  No transport cost data — add a pair in the Transport Costs editor
                                </span>
                              )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openTransport(visit.region_id, visits[idx + 1].region_id);
                                }}
                                className="inline-flex items-center gap-1 h-6 px-2 rounded text-[11px] text-text-secondary hover:bg-surface-2 hover:text-text-primary transition-colors ml-auto shrink-0"
                                title="View all transport options"
                              >
                                🛣️ Routes
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Gap editor */}
        {visits.length > 1 && (
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">Travel Gaps</h3>
            <div className="space-y-2">
              {visits.slice(1).map((visit, idx) => (
                <div key={visit.visit_id} className="flex items-center gap-3">
                  <span className="text-xs text-text-tertiary font-mono w-8">{idx + 1}→{idx + 2}</span>
                  <span className="text-xs text-text-secondary flex-1">
                    {data.regions[visits[idx].region_id]?.region_name} → {data.regions[visit.region_id]?.region_name}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={visit.gap_days_before}
                    onChange={(e) => setVisitGap(visit.visit_id, Number(e.target.value))}
                    className="w-32 accent-rose-500"
                  />
                  <span className="text-xs font-mono w-12 text-right text-text-primary">{visit.gap_days_before}d</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => openAddRegion(null)}
            className="brand-gradient text-white border-0"
            title="Add a region via the dropdown picker"
          >
            <Plus className="w-4 h-4 mr-1.5" /> Add Region
          </Button>
          <Button variant="outline" size="sm" onClick={() => setView("map")} title="Open the map view">
            <MapPin className="w-4 h-4 mr-1.5" /> Map
          </Button>
          <Button variant="outline" size="sm" onClick={() => setView("optimize")}>
            ⚡ Optimize
          </Button>
          <Button variant="outline" size="sm" onClick={() => setView("compare")}>
            ⚖️ Save to Compare
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleShare}
            disabled={isSharing || visits.length === 0}
            className="ml-auto"
            title="Save to cloud and copy a shareable link"
          >
            <Share2 className="w-4 h-4 mr-1.5" />
            {isSharing ? "Sharing…" : "Share"}
          </Button>
        </div>
      </div>

      {/* Dialogs — rendered at the bottom of the view so they overlay the
          full itinerary, not just one row. */}
      <AddRegionDialog
        open={addRegionOpen}
        onOpenChange={setAddRegionOpen}
        onAdd={handleAddRegion}
        insertIndex={addRegionInsertAt}
      />
      <TransportDialog
        open={transportOpen}
        onOpenChange={setTransportOpen}
        fromRegionId={transportDialogLeg?.from ?? null}
        toRegionId={transportDialogLeg?.to ?? null}
      />
    </div>
  );
}

function DurationEditor({ value, onChange }: { value: number; onChange: (d: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (editing) {
    return (
      <div className="flex items-center justify-end gap-1">
        <input
          type="number"
          min={1}
          max={90}
          value={draft}
          onChange={(e) => { const n = Number(e.target.value); setDraft(isNaN(n) ? value : n); }}
          onBlur={() => { const safe = Math.max(1, Math.min(90, draft || 1)); onChange(safe); setEditing(false); }}
          onKeyDown={(e) => { if (e.key === "Enter") { const safe = Math.max(1, Math.min(90, draft || 1)); onChange(safe); setEditing(false); } if (e.key === "Escape") setEditing(false); }}
          autoFocus
          className="w-14 text-right text-xs border border-surface-3 rounded px-1 py-0.5 bg-surface-0 text-text-primary"
        />
        <span className="text-[10px] text-text-tertiary">d</span>
      </div>
    );
  }
  return (
    <button
      onClick={(e) => { e.stopPropagation(); setDraft(value); setEditing(true); }}
      className="font-mono text-text-primary hover:bg-surface-2 rounded px-1.5 py-0.5"
    >
      {value}d
    </button>
  );
}

function Sep() {
  return <span className="text-surface-3">·</span>;
}
