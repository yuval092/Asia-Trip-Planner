"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { REGION_LIST } from "@/lib/data";
import { useUIStore } from "@/stores/uiStore";
import { countryFlag, countryName, formatCost } from "@/lib/utils/format";
import { Plus, Check, MapPin } from "lucide-react";

// ───────────────────────────────────────────────────────────────────────────
// AddRegionDialog
// Allows the user to add a region to the itinerary via a dropdown picker
// (instead of clicking a pin on the map). Regions are grouped by country,
// hidden regions are filtered out, and a preview card is shown once a
// region is selected.
//
// Props:
//   • open / onOpenChange — control dialog visibility.
//   • onAdd(regionId, durationDays, gapDaysBefore) — called when the user
//     confirms. The parent decides whether to append or insert at
//     `insertIndex`.
//   • insertIndex — null = append to end of itinerary; number = insert at
//     that position. When inserting between two visits (insertIndex > 0
//     and insertIndex < visits.length), the gap_days_before field is shown
//     so the user can buffer the new visit from the previous one.
// ───────────────────────────────────────────────────────────────────────────

interface AddRegionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (regionId: string, durationDays: number, gapDaysBefore: number) => void;
  insertIndex: number | null;
}

const MIN_DURATION = 1;
const MAX_DURATION = 90;
const MAX_GAP = 30;

export function AddRegionDialog({
  open,
  onOpenChange,
  onAdd,
  insertIndex,
}: AddRegionDialogProps) {
  const hiddenRegions = useUIStore((s) => s.hiddenRegions);

  // Filter out hidden regions + group by country_code (preserving the order
  // regions appear in REGION_LIST, which is already country-clustered).
  const groupedByCountry = useMemo(() => {
    const visible = REGION_LIST.filter((r) => !hiddenRegions.has(r.region_id));
    const groups: Record<string, typeof visible> = {};
    for (const r of visible) {
      if (!groups[r.country_code]) groups[r.country_code] = [];
      groups[r.country_code].push(r);
    }
    // Sort countries alphabetically by code for stable ordering.
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [hiddenRegions]);

  const [regionId, setRegionId] = useState<string>("");
  const [duration, setDuration] = useState<number>(7);
  const [gap, setGap] = useState<number>(0);

  // Reset internal state every time the dialog opens so a previous
  // selection doesn't leak into a fresh "add region" interaction.
  useEffect(() => {
    if (open) {
      setRegionId("");
      setDuration(7);
      setGap(0);
    }
  }, [open]);

  const selected = regionId
    ? REGION_LIST.find((r) => r.region_id === regionId) ?? null
    : null;

  // Show the gap_days_before field only when inserting *between* two
  // existing visits (i.e. insertIndex is a number, not 0, and not at the
  // very end of the list). When appending to the end or inserting at the
  // very beginning, a gap doesn't make sense — there's no prior visit to
  // buffer against (or, for index 0, the gap conceptually belongs to the
  // *next* visit, not the new one).
  const showGapField =
    insertIndex !== null && insertIndex > 0;

  const isValid =
    regionId !== "" &&
    duration >= MIN_DURATION &&
    duration <= MAX_DURATION &&
    gap >= 0 &&
    gap <= MAX_GAP;

  const title = insertIndex === null
    ? "Add Region to Itinerary"
    : `Insert Region at Position ${insertIndex + 1}`;

  const description = insertIndex === null
    ? "Pick a region from the dropdown to append it to the end of your itinerary."
    : "Pick a region from the dropdown to insert it between two existing visits.";

  function handleConfirm() {
    if (!isValid || !selected) return;
    onAdd(selected.region_id, duration, showGapField ? gap : 0);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-rose-500" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {/* Region dropdown — grouped by country, flag + name + region_id */}
        <div className="space-y-2">
          <Label htmlFor="region-select">Region</Label>
          <Select value={regionId} onValueChange={setRegionId}>
            <SelectTrigger id="region-select" className="w-full">
              <SelectValue placeholder="Select a region…" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {groupedByCountry.map(([countryCode, regions]) => (
                <SelectGroup key={countryCode}>
                  <SelectLabel>
                    {countryFlag(countryCode)} {countryName(countryCode)}
                  </SelectLabel>
                  {regions.map((r) => (
                    <SelectItem key={r.region_id} value={r.region_id}>
                      <span className="mr-1">{r.emoji}</span>
                      {r.region_name}
                      <span className="ml-1 text-[10px] text-text-tertiary font-mono">
                        {r.region_id}
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Region preview — appears once a region is chosen */}
        {selected && (
          <div className="rounded-lg border border-surface-3 bg-surface-1 p-3 space-y-2">
            <div className="flex items-start gap-3">
              <div className="text-3xl leading-none">{selected.emoji}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-text-primary">
                    {selected.region_name}
                  </span>
                  <Badge variant="outline" className="text-[10px] h-4 px-1 font-mono">
                    {selected.region_id}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] h-4 px-1">
                    {countryFlag(selected.country_code)} {countryName(selected.country_code)}
                  </Badge>
                </div>
                <p className="text-xs text-text-secondary mt-1 leading-snug">
                  {selected.attractions}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-text-tertiary pt-1 border-t border-surface-3">
              <span>
                <span className="text-text-secondary font-medium">Budget:</span>{" "}
                {formatCost(selected.daily_budget_usd[0])}–{formatCost(selected.daily_budget_usd[1])}/day
              </span>
              <span>
                <span className="text-text-secondary font-medium">Stay:</span>{" "}
                {selected.recommended_duration_days
                  ? `${selected.recommended_duration_days[0]}–${selected.recommended_duration_days[1]}d`
                  : "—"}
              </span>
            </div>
          </div>
        )}

        {/* Duration editor — slider + number input, 1–90 days */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="duration-input">Duration</Label>
            <div className="flex items-center gap-1">
              <Input
                id="duration-input"
                type="number"
                min={MIN_DURATION}
                max={MAX_DURATION}
                value={duration}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (!Number.isNaN(n)) setDuration(n);
                }}
                className="w-16 h-7 text-right text-xs"
              />
              <span className="text-xs text-text-tertiary">days</span>
            </div>
          </div>
          <Slider
            min={MIN_DURATION}
            max={MAX_DURATION}
            step={1}
            value={[duration]}
            onValueChange={(v) => setDuration(v[0])}
            className="w-full"
          />
          <div className="flex justify-between text-[10px] text-text-tertiary">
            <span>{MIN_DURATION}d</span>
            <span>{MAX_DURATION}d</span>
          </div>
        </div>

        {/* Gap days before — only when inserting between visits */}
        {showGapField && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="gap-input">Gap days before</Label>
              <div className="flex items-center gap-1">
                <Input
                  id="gap-input"
                  type="number"
                  min={0}
                  max={MAX_GAP}
                  value={gap}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isNaN(n)) setGap(n);
                  }}
                  className="w-16 h-7 text-right text-xs"
                />
                <span className="text-xs text-text-tertiary">days</span>
              </div>
            </div>
            <Slider
              min={0}
              max={MAX_GAP}
              step={1}
              value={[gap]}
              onValueChange={(v) => setGap(v[0])}
              className="w-full"
            />
            <p className="text-[10px] text-text-tertiary">
              Buffer between the previous visit&apos;s end and this region&apos;s start (0–30 days).
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!isValid}
            className="brand-gradient text-white border-0"
          >
            {insertIndex === null ? (
              <>
                <Plus className="w-4 h-4 mr-1.5" /> Add to itinerary
              </>
            ) : (
              <>
                <Check className="w-4 h-4 mr-1.5" /> Insert region
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
