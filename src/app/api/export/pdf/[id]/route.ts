// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 2 — PDF export (text fallback)
//
// GET /api/export/pdf/:id — plain-text summary of the trip.
//
// PDF generation requires heavy libraries (puppeteer / @react-pdf), which we
// don't want to bundle into the v4.0 server. As a lightweight fallback this
// route returns a human-readable plain-text itinerary with the same
// Content-Disposition filename "itinerary.pdf.txt".
//
// TODO: replace with a real PDF renderer (puppeteer headless or
// @react-pdf/renderer) once server-side Chromium is available.
// ───────────────────────────────────────────────────────────────────────────

import { db } from "@/lib/db";
import { REGIONS } from "@/lib/data";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    const trip = await db.trip.findUnique({
      where: { id },
      include: { visits: { orderBy: { order_idx: "asc" } } },
    });
    if (!trip) {
      return new Response("Trip not found.", { status: 404, headers: { "Content-Type": "text/plain" } });
    }

    const sortedVisits = trip.visits.slice().sort((a, b) => a.order_idx - b.order_idx);
    const totalDays = sortedVisits.reduce((s, v) => s + v.duration_days + v.gap_days_before, 0);
    const countries = new Set(sortedVisits.map((v) => v.region_id.split("-")[0]));

    let settings: Record<string, unknown> = {};
    try {
      settings = JSON.parse(trip.settings || "{}");
    } catch {
      /* keep empty */
    }

    const lines: string[] = [
      "ASIA BACKPACKING TRIP PLANNER — ITINERARY SUMMARY",
      "=".repeat(60),
      "",
      `Trip name:    ${trip.name}`,
      `Start date:   ${trip.start_date}`,
      `Total stops:  ${sortedVisits.length}`,
      `Total days:   ${totalDays}`,
      `Countries:    ${countries.size} (${[...countries].join(", ")})`,
      `Created:      ${trip.created_at.toISOString()}`,
      `Updated:      ${trip.updated_at.toISOString()}`,
      "",
      "-".repeat(60),
      "ITINERARY",
      "-".repeat(60),
      "",
    ];

    sortedVisits.forEach((v, i) => {
      const region = REGIONS[v.region_id];
      const name = region?.region_name ?? v.region_id;
      const dailyAvg = region
        ? (region.daily_budget_usd[0] + region.daily_budget_usd[1]) / 2
        : 0;
      const cost = dailyAvg * v.duration_days;
      lines.push(
        `${i + 1}. ${name}  (${v.region_id})`,
        `   ${v.start_date} → ${v.end_date}  ·  ${v.duration_days} day(s)` +
          (v.gap_days_before > 0 ? `  ·  +${v.gap_days_before}d gap before` : "") +
          (v.is_transit ? "  ·  [transit]" : ""),
        `   Est. cost: $${cost.toFixed(0)}  (avg $${dailyAvg.toFixed(0)}/day)`,
      );
      if (region) {
        lines.push(
          `   Lat/Lng: ${region.lat.toFixed(2)}, ${region.lng.toFixed(2)}  ·  ${region.country_code}`,
        );
      }
      lines.push("");
    });

    lines.push("-".repeat(60));
    lines.push("SETTINGS");
    lines.push("-".repeat(60));
    lines.push("");
    lines.push(JSON.stringify(settings, null, 2));
    lines.push("");
    lines.push(
      "(Note: this endpoint is a plain-text fallback. A real PDF renderer can be",
      " plugged in here — see TODO in source.)",
    );

    return new Response(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="itinerary.txt"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[GET /api/export/pdf/:id] error:", message);
    return new Response(`Failed to generate summary: ${message}`, {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
