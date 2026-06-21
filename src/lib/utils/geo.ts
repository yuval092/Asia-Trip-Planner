// ───────────────────────────────────────────────────────────────────────────
// Geo Utilities — Haversine, distance, backtracking index, clustering.
// ───────────────────────────────────────────────────────────────────────────

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Haversine distance between two lat/lng points in kilometers. */
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Compute the backtracking index: total path length / straight-line distance
 * from start to end. Values > 2.0 are flagged as inefficient.
 */
export function backtrackingIndex(
  points: { lat: number; lng: number }[],
): number {
  if (points.length < 2) return 1;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(points[i - 1], points[i]);
  }
  const direct = haversineKm(points[0], points[points.length - 1]);
  if (direct < 1) return 1; // Same point — no backtracking possible
  return total / direct;
}

/**
 * Detect geographic backtracking events — net vector reversals > 500 km.
 * Counts the number of times consecutive legs reverse direction significantly.
 */
export function countBacktrackingEvents(
  points: { lat: number; lng: number }[],
  thresholdKm = 500,
): number {
  if (points.length < 3) return 0;
  let events = 0;
  for (let i = 2; i < points.length; i++) {
    const leg1 = haversineKm(points[i - 2], points[i - 1]);
    const leg2 = haversineKm(points[i - 1], points[i]);
    if (leg1 < 50 || leg2 < 50) continue;
    // Dot product of the two leg vectors (in lat/lng space)
    const v1 = { x: points[i - 1].lng - points[i - 2].lng, y: points[i - 1].lat - points[i - 2].lat };
    const v2 = { x: points[i].lng - points[i - 1].lng, y: points[i].lat - points[i - 1].lat };
    const dot = v1.x * v2.x + v1.y * v2.y;
    if (dot < 0 && leg2 > thresholdKm) events++;
  }
  return events;
}

/** Group nearby regions (centroid distance < thresholdKm) into clusters. */
export function clusterRegions<T extends { lat: number; lng: number; region_id: string }>(
  regions: T[],
  thresholdKm = 400,
): T[][] {
  const clusters: T[][] = [];
  const assigned = new Set<string>();
  for (const r of regions) {
    if (assigned.has(r.region_id)) continue;
    const cluster: T[] = [r];
    assigned.add(r.region_id);
    for (const other of regions) {
      if (assigned.has(other.region_id)) continue;
      if (haversineKm(r, other) < thresholdKm) {
        cluster.push(other);
        assigned.add(other.region_id);
      }
    }
    clusters.push(cluster);
  }
  return clusters;
}
