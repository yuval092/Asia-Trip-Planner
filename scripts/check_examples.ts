import { EXAMPLES } from "@/lib/data/examples";
import { REGIONS } from "@/lib/data/regions";

console.log(`Total examples: ${EXAMPLES.length}`);

let badRefs = 0;
for (const ex of EXAMPLES) {
  for (const v of ex.visits) {
    if (!REGIONS[v.region_id]) {
      console.log(`EXAMPLE ${ex.id}: unknown region_id ${v.region_id}`);
      badRefs++;
    }
  }
}
console.log(`Bad refs: ${badRefs}`);
console.log("Done");
