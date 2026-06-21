import { REGIONS } from "@/lib/data/regions";
import type { TravelRegion } from "@/types";

const keys = Object.keys(REGIONS);
console.log(`Total regions: ${keys.length}`);

const requiredFields: (keyof TravelRegion)[] = [
  "region_id", "country_code", "region_name", "emoji", "destinations",
  "lat", "lng", "climate_zone", "elevation_profile", "min_elevation_m",
  "max_elevation_m", "requires_acclimatization", "health_risk_score",
  "connectivity_score", "peak_months", "shoulder_months", "off_months",
  "daily_budget_usd", "attractions", "transport_connections",
  "confidence_score", "hidden_by_default"
];

for (const id of keys) {
  const r = REGIONS[id];
  for (const f of requiredFields) {
    const v = (r as any)[f];
    if (v === undefined || v === null) {
      console.log(`MISSING field ${f} in region ${id}`);
    }
  }
  if (typeof r.lat !== "number") console.log(`${id}: lat not number: ${r.lat}`);
  if (typeof r.lng !== "number") console.log(`${id}: lng not number: ${r.lng}`);
  if (typeof r.health_risk_score !== "number") console.log(`${id}: health_risk_score not number`);
  if (typeof r.connectivity_score !== "number") console.log(`${id}: connectivity_score not number`);
  if (typeof r.confidence_score !== "number") console.log(`${id}: confidence_score not number`);
  if (!Array.isArray(r.peak_months)) console.log(`${id}: peak_months not array`);
  if (!Array.isArray(r.shoulder_months)) console.log(`${id}: shoulder_months not array`);
  if (!Array.isArray(r.off_months)) console.log(`${id}: off_months not array`);
  if (!Array.isArray(r.destinations)) console.log(`${id}: destinations not array`);
  if (!Array.isArray(r.daily_budget_usd) || r.daily_budget_usd.length !== 2) console.log(`${id}: daily_budget_usd bad`);
  if (typeof r.hidden_by_default !== "boolean") console.log(`${id}: hidden_by_default not boolean`);
  if (typeof r.requires_acclimatization !== "boolean") console.log(`${id}: requires_acclimatization not boolean`);
  if (r.region_id !== id) console.log(`${id}: region_id mismatch (got ${r.region_id})`);
}
console.log("Done checking regions");
