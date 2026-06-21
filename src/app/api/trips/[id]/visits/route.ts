// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 2 — Visit creation API
//
// POST /api/trips/:id/visits — add a visit to a trip (requires ownerToken)
// ───────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import { db } from "@/lib/db";

interface AddVisitBody {
  ownerToken: string;
  visit: {
    region_id: string;
    start_date?: string;
    end_date?: string;
    duration_days?: number;
    gap_days_before?: number;
    is_transit?: boolean;
    order_idx?: number;
  };
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let body: AddVisitBody;
  try {
    body = (await req.json()) as AddVisitBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body?.ownerToken) {
    return NextResponse.json({ error: "Missing required field: ownerToken." }, { status: 401 });
  }
  if (!body.visit || !body.visit.region_id) {
    return NextResponse.json({ error: "Missing required field: visit.region_id." }, { status: 400 });
  }

  try {
    const trip = await db.trip.findUnique({ where: { id } });
    if (!trip) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
    if (trip.owner_token !== body.ownerToken) {
      return NextResponse.json({ error: "Forbidden: owner token mismatch." }, { status: 403 });
    }

    // Determine order_idx: if not provided, append at end.
    let orderIdx = body.visit.order_idx;
    if (orderIdx === undefined || orderIdx === null) {
      const count = await db.visit.count({ where: { trip_id: id } });
      orderIdx = count;
    }

    const visit = await db.visit.create({
      data: {
        trip_id: id,
        region_id: body.visit.region_id,
        start_date: body.visit.start_date ?? "",
        end_date: body.visit.end_date ?? "",
        duration_days: body.visit.duration_days ?? 0,
        gap_days_before: body.visit.gap_days_before ?? 0,
        is_transit: body.visit.is_transit ?? false,
        order_idx: orderIdx,
      },
    });

    return NextResponse.json(
      {
        id: visit.id,
        visit_id: visit.id,
        region_id: visit.region_id,
        start_date: visit.start_date,
        end_date: visit.end_date,
        duration_days: visit.duration_days,
        gap_days_before: visit.gap_days_before,
        is_transit: visit.is_transit,
        order_idx: visit.order_idx,
      },
      { status: 201 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[POST /api/trips/:id/visits] error:", message);
    return NextResponse.json({ error: `Failed to add visit: ${message}` }, { status: 500 });
  }
}
