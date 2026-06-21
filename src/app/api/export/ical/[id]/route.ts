// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 2 — iCalendar (.ics) export
//
// GET /api/export/ical/:id — generate an RFC 5545 .ics file with one VEVENT
// per visit. SUMMARY = region name, DTSTART/DTEND as VALUE=DATE (all-day),
// LOCATION = "lat,lng", DESCRIPTION includes region_id + duration + dates.
//
// Returns Content-Type: text/calendar with Content-Disposition attachment.
// ───────────────────────────────────────────────────────────────────────────

import { db } from "@/lib/db";
import { REGIONS } from "@/lib/data";
import { addDays, addDaysISO, parseISO, toISO } from "@/lib/utils/date";

/** Format an ISO date (YYYY-MM-DD) as an iCal DATE: YYYYMMDD. */
function fmtDate(iso: string): string {
  return iso.replace(/-/g, "");
}

/** Format a Date as an iCal UTC DATETIME: YYYYMMDDTHHMMSSZ. */
function fmtUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

/** RFC 5545 line folding: split at 75 octets, continuation lines start with space. */
function foldLine(line: string): string {
  if (line.length <= 75) return line;
  const chunks: string[] = [];
  let rest = line;
  chunks.push(rest.slice(0, 75));
  rest = rest.slice(75);
  while (rest.length > 0) {
    chunks.push(" " + rest.slice(0, 74));
    rest = rest.slice(74);
  }
  return chunks.join("\r\n");
}

/** Escape text per RFC 5545: \\, \;, \n, \N. */
function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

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

    const dtstamp = fmtUTC(new Date());
    const lines: string[] = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Asia Backpacking Trip Planner v4.0//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${escapeText(trip.name || "Asia Backpacking Trip")}`,
      `X-WR-RELCALID:${trip.id}`,
    ];

    const sortedVisits = trip.visits.slice().sort((a, b) => a.order_idx - b.order_idx);

    for (const v of sortedVisits) {
      const region = REGIONS[v.region_id];
      const regionName = region?.region_name ?? v.region_id;
      const startDate = v.start_date || trip.start_date;
      // DTEND is exclusive for VALUE=DATE events: add one day to end_date.
      const endDateExcl = v.end_date
        ? addDaysISO(v.end_date, 1)
        : toISO(addDays(parseISO(startDate), Math.max(1, v.duration_days)));
      const location = region
        ? `${region.lat.toFixed(4)},${region.lng.toFixed(4)}`
        : "";
      const description = [
        `Region: ${v.region_id}`,
        `Duration: ${v.duration_days} day(s)`,
        `Dates: ${startDate} → ${v.end_date || startDate}`,
        v.is_transit ? "Transit: yes" : "",
        v.gap_days_before > 0 ? `Gap before: ${v.gap_days_before} day(s)` : "",
      ]
        .filter(Boolean)
        .join("\\n");

      lines.push(
        "BEGIN:VEVENT",
        `UID:${v.id}@abp-v4`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${fmtDate(startDate)}`,
        `DTEND;VALUE=DATE:${fmtDate(endDateExcl)}`,
        `SUMMARY:${escapeText(regionName)}`,
      );
      if (location) {
        lines.push(`LOCATION:${escapeText(location)}`);
      }
      lines.push(`DESCRIPTION:${description}`, "END:VEVENT");
    }

    lines.push("END:VCALENDAR");

    const ics = lines.map(foldLine).join("\r\n") + "\r\n";

    return new Response(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="itinerary.ics"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[GET /api/export/ical/:id] error:", message);
    return new Response(`Failed to generate iCal: ${message}`, {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
