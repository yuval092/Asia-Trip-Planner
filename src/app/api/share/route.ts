// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 2 — Share-link creation API
//
// POST /api/share — body { tripId, ownerToken }
//   Generates an 8-char short code, stores a ShareLink with 90-day expiry,
//   and returns { shortCode, expiresAt }.
// ───────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { customAlphabet } from "nanoid";

// URL-safe alphabet, no ambiguous chars (no 0/O/1/l/I). 8 chars ≈ 47 bits.
const generateShortCode = customAlphabet(
  "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz",
  8,
);

const EXPIRY_DAYS = 90;

interface ShareBody {
  tripId: string;
  ownerToken: string;
}

async function generateUniqueCode(): Promise<string> {
  // Try a few times in case of the rare collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateShortCode();
    const existing = await db.shareLink.findUnique({ where: { short_code: code } });
    if (!existing) return code;
  }
  // Extremely unlikely fallback — append a millisecond timestamp tail.
  return (generateShortCode() + Date.now().toString(36)).slice(0, 12);
}

export async function POST(req: Request) {
  let body: ShareBody;
  try {
    body = (await req.json()) as ShareBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body?.tripId || !body.ownerToken) {
    return NextResponse.json(
      { error: "Missing required fields: tripId, ownerToken." },
      { status: 400 },
    );
  }

  try {
    const trip = await db.trip.findUnique({ where: { id: body.tripId } });
    if (!trip) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
    if (trip.owner_token !== body.ownerToken) {
      return NextResponse.json({ error: "Forbidden: owner token mismatch." }, { status: 403 });
    }

    const shortCode = await generateUniqueCode();
    const expiresAt = new Date(Date.now() + EXPIRY_DAYS * 24 * 60 * 60 * 1000);

    const link = await db.shareLink.create({
      data: {
        trip_id: trip.id,
        short_code: shortCode,
        expires_at: expiresAt,
      },
    });

    return NextResponse.json(
      { shortCode: link.short_code, expiresAt: link.expires_at.toISOString() },
      { status: 201 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[POST /api/share] error:", message);
    return NextResponse.json({ error: `Failed to create share link: ${message}` }, { status: 500 });
  }
}
