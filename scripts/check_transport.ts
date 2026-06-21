import { TRANSPORT_COSTS } from "@/lib/data/transportCosts";

console.log(`Total transport costs: ${TRANSPORT_COSTS.length}`);

let sameRegionPairs = 0;
for (const t of TRANSPORT_COSTS) {
  if (t.from_region === t.to_region) {
    sameRegionPairs++;
    console.log(`SAME-REGION PAIR: ${t.from_region} -> ${t.to_region} cost=${t.cost_usd}`);
  }
  if (t.duration_hours > 48) {
    console.log(`LONG DURATION: ${t.from_region} -> ${t.to_region} dur=${t.duration_hours}`);
  }
  if (t.cost_usd < 0) {
    console.log(`NEGATIVE COST: ${t.from_region} -> ${t.to_region} cost=${t.cost_usd}`);
  }
  if (t.score < 0 || t.score > 1) {
    console.log(`BAD SCORE: ${t.from_region} -> ${t.to_region} score=${t.score}`);
  }
}
console.log(`Same-region pairs: ${sameRegionPairs}`);
console.log("Done");
