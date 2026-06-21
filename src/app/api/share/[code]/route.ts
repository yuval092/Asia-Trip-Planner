// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 2 — Share-link resolution API (read-only)
//
// GET /api/share/:code — resolve a short code to the trip + visits.
//   Returns 404 if the code is not found or has expired.
// ───────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { serializeTrip } from "../../trips/route";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;

  if (!code) {
    return NextResponse.json({ error: "Missing share code." }, { status: 400 });
  }

  try {
    const link = await db.shareLink.findUnique({
      where: { short_code: code },
      include: { trip: { include: { visits: true } } },
    });

    if (!link) {
      return NextResponse.json({ error: "Share link not found." }, { status: 404 });
    }
    if (link.expires_at && link.expires_at.getTime() < Date.now()) {
      return NextResponse.json({ error: "Share link has expired." }, { status: 404 });
    }

    // Read-only: do NOT surface ownerToken.
    const trip = serializeTrip(link.trip);
    return NextResponse.json({
      shortCode: link.short_code,
      expiresAt: link.expires_at.toISOString(),
      trip: {
        id: trip.id,
        name: trip.name,
        startDate: trip.startDate,
        settings: trip.settings,
        createdAt: trip.createdAt,
        updatedAt: trip.updatedAt,
        visits: trip.visits,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[GET /api/share/:code] error:", message);
    return NextResponse.json({ error: `Failed to resolve share link: ${message}` }, { status: 500 });
  }
}
