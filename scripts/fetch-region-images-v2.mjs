// Fetch 5 DISTINCT, THEMED real travel photos per region via `z-ai image-search`.
//
// For each of the 57 regions we run 5 separate themed queries:
//   1. landscape  — wide landscape / nature shot of the region's primary destination
//   2. street     — street / city scene of the primary destination
//   3. food       — food / market / culture shot of the country/region
//   4. people     — people / local life / activity shot
//   5. adventure  — landmark / adventure / outdoor shot
//
// The landscape query returns 2 URLs (cover + gallery[0]); the other four
// return 1 URL each. Total = 6 URLs per region (1 cover + 5 gallery) so the
// existing codegen script (scripts/generate-region-images-ts.mjs) works
// unchanged.
//
// Results are stored in /home/z/my-project/.cache/region-images-v2.json.
// Re-runs skip regions that are already fully cached (all 5 themes present),
// so partial progress survives interruptions.
//
// Usage:  node scripts/fetch-region-images-v2.mjs

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = join(__dirname, "..", ".cache", "region-images-v2.json");

// ─── Themed queries per region ────────────────────────────────────────────
// 5 themes × 57 regions = 285 hand-tuned travel-photo queries.
// Each query is built from the region's most iconic destination + a
// theme-specific suffix that biases toward REAL CAMERA PHOTOS (we add words
// like "travel photography", "old town", "street market" rather than
// "illustration" or "vector").
const REGION_THEME_QUERIES = {
  // Thailand
  "TH-N":  ["Chiang Mai temple mountain landscape Thailand travel photography",
            "Chiang Mai old city street scene Thailand",
            "Thai street food night market Chiang Mai",
            "Thai monk alms giving ceremony Chiang Mai",
            "Pai canyon Thailand viewpoint sunset"],
  "TH-C":  ["Bangkok Grand Palace Wat Arun river skyline Thailand",
            "Bangkok street scene neon night Thailand",
            "Thai street food pad thai Bangkok market",
            "tuk tuk Bangkok traffic Thailand street life",
            "Ayutthaya temple ruins Thailand ancient"],
  "TH-SW": ["Railay beach Krabi limestone karst Thailand aerial",
            "Phuket old town street scene Thailand",
            "Thai seafood beach restaurant Phuket Krabi",
            "longtail boat Andaman coast Thailand fishermen",
            "Koh Phi Phi Maya Bay Thailand adventure kayak"],
  "TH-SE": ["Koh Phangan beach palm tropical Thailand",
            "Koh Samui fishermans village street Thailand",
            "Thai green curry coconut southern Thailand food",
            "Koh Tao scuba diving snorkeling Thailand",
            "Koh Phangan full moon party beach Thailand"],
  "TH-IS": ["Nong Khai Mekong river sunset Thailand landscape",
            "Chiang Khan walking street old town Thailand",
            "Isan Thai street food som tam papaya salad",
            "Thai rice farming farmer Isan countryside",
            "Sala Kaew Ku sculpture park Nong Khai Thailand"],
  // Vietnam
  "VN-NW": ["Sapa Ha Giang rice terraces Vietnam mountain valley",
            "Sapa town street market Vietnam hill tribe",
            "Vietnamese pho noodle soup Sapa local food",
            "Hmong hill tribe woman Sapa Vietnam traditional dress",
            "Ha Giang loop motorbike road Vietnam adventure"],
  "VN-NE": ["Ha Long Bay limestone karst emerald water Vietnam aerial",
            "Cat Ba island fishing village street Vietnam",
            "Vietnamese seafood Ha Long Bay grilled squid",
            "Ha Long Bay junk boat tourists Vietnam cruise",
            "Ha Long Bay kayak cave exploration Vietnam"],
  "VN-NP": ["Hanoi Old Quarter street scene Vietnam",
            "Hanoi Hoan Kiem lake street life Vietnam",
            "Vietnamese bun cha Hanoi street food",
            "Hanoi cyclo rider Old Quarter Vietnam",
            "Tam Coc Ninh Binh rice fields river boat Vietnam"],
  "VN-PN": ["Phong Nha karst jungle river Vietnam landscape",
            "Phong Nha town street scene Vietnam rural",
            "Vietnamese country meal Phong Nha local food",
            "Phong Nha cave explorer tourists Vietnam",
            "Son Doong cave entrance Vietnam adventure"],
  "VN-C":  ["Hoi An ancient town lanterns river Vietnam night",
            "Hoi An Japanese bridge old town street Vietnam",
            "Vietnamese banh mi Hoi An street food",
            "Hoi An lantern festival night tourists Vietnam",
            "Hue Imperial Citadel Vietnam landmark"],
  "VN-DL": ["Dalat pine forest hills waterfall Vietnam landscape",
            "Dalat French colonial town street Vietnam",
            "Vietnamese coffee Dalat highlands local",
            "Dalat flower garden market Vietnam",
            "Dalat motorbike mountain road Vietnam adventure"],
  "VN-S":  ["Ho Chi Minh City skyline Saigon river Vietnam",
            "Ho Chi Minh City District 1 street scene Vietnam",
            "Vietnamese banh xeo Ho Chi Minh street food",
            "Mekong Delta floating market boat Vietnam",
            "Mui Ne sand dunes Vietnam adventure"],
  "VN-PQ": ["Phu Quoc island beach sunset palm Vietnam tropical",
            "Phu Quoc night market street scene Vietnam",
            "Vietnamese seafood Phu Quoc grill beach",
            "Phu Quoc fisherman boat Vietnam local life",
            "Phu Quoc snorkeling coral reef Vietnam adventure"],
  // India
  "IN-LH": ["Manali Dharamshala Himalaya mountain valley India landscape",
            "McLeod Ganj Dharamshala street scene India",
            "Indian momos Dharamshala Tibetan street food",
            "Tibetan monk Dharamshala India prayer",
            "Triund trek Dharamshala India adventure hiking"],
  "IN-HH": ["Pangong Tso lake Ladakh India mountain landscape",
            "Leh old town street scene Ladakh India",
            "Ladakhi thukpa soup local food India",
            "Spiti valley monastery monk India Buddhist",
            "Nubra valley camel sand dune Ladakh India adventure"],
  "IN-NP": ["Taj Mahal Agra India sunrise reflection landmark",
            "Varanasi ghats street scene India Ganges",
            "Indian chaat street food Varanasi Jaipur",
            "Sadhu Varanasi ghats India holy man",
            "Amber Fort Jaipur India landmark adventure"],
  "IN-SI": ["Kerala backwaters houseboat palm India tropical",
            "Fort Kochi street scene Kerala India",
            "South Indian dosa Kerala street food",
            "Kathakali dancer Kerala India traditional",
            "Hampi boulder ruins Karnataka India adventure"],
  "IN-AN": ["Havelock island beach coral Andaman India tropical",
            "Port Blair street scene Andaman India",
            "Andaman seafood grill beach India",
            "Andaman island fisherman boat India",
            "Havelock scuba diving coral Andaman India adventure"],
  // Nepal
  "NP-HT": ["Everest Base Camp Himalaya Nepal mountain landscape",
            "Namche Bazaar street scene Nepal trekking",
            "Nepali dal bhat local food trekking",
            "Sherpa porter Nepal Himalaya trekking",
            "Annapurna circuit Nepal trek adventure"],
  "NP-HC": ["Kathmandu Durbar Square temple Nepal architecture",
            "Thamel Kathmandu street scene Nepal",
            "Nepali momo Kathmandu street food",
            "Pokhara lakeside Phewa Nepal local life",
            "Swayambhunath stupa Kathmandu Nepal landmark"],
  "NP-ST": ["Chitwan Nepal grassland rhino jungle landscape",
            "Chitwan Tharu village street scene Nepal",
            "Nepali Tharu local food Chitwan",
            "Elephant safari Chitwan Nepal wildlife",
            "Lumbini birthplace Buddha Nepal landmark"],
  // Sri Lanka
  "LK-SW": ["Mirissa beach sunset palm Sri Lanka tropical",
            "Galle fort old town street Sri Lanka",
            "Sri Lankan rice and curry seafood Mirissa",
            "Stilt fisherman Galle Sri Lanka traditional",
            "Whale watching Mirissa Sri Lanka adventure"],
  "LK-EC": ["Arugam Bay beach surf Sri Lanka tropical coast",
            "Trincomalee town street scene Sri Lanka",
            "Sri Lankan crab curry Trincomalee food",
            "Surfer Arugam Bay Sri Lanka beach life",
            "Koneswaram temple Trincomalee Sri Lanka landmark"],
  "LK-HC": ["Ella Nine Arch Bridge Sri Lanka tea plantation landscape",
            "Nuwara Eliya colonial town street Sri Lanka",
            "Sri Lankan tea pickers Ella Nuwara Eliya",
            "Kandy Esala Perahera Sri Lanka cultural",
            "Adam's Peak sunrise Sri Lanka hike adventure"],
  "LK-CT": ["Sigiriya rock fortress Sri Lanka aerial landmark",
            "Dambulla cave temple street Sri Lanka",
            "Sri Lankan kottu Dambulla local food",
            "Polonnaruwa ancient ruins Sri Lanka tourists",
            "Minneriya elephant safari Sri Lanka adventure"],
  // Cambodia
  "KH-AS": ["Angkor Wat Siem Reap Cambodia sunrise reflection temple landmark",
            "Siem Reap Pub Street night market Cambodia",
            "Cambodian amok fish curry Siem Reap food",
            "Angkor Wat monk Cambodia traditional",
            "Ta Prohm temple trees Siem Reap Cambodia adventure"],
  "KH-PP": ["Phnom Penh Royal Palace riverfront Cambodia skyline",
            "Phnom Penh central market street scene Cambodia",
            "Cambodian street food Phnom Penh market",
            "Mekong river boat Phnom Penh Cambodia life",
            "Tuol Sleng museum Phnom Penh Cambodia landmark"],
  "KH-SC": ["Koh Rong island beach Cambodia tropical sunset",
            "Kampot riverside street scene Cambodia",
            "Cambodian seafood Kampot pepper crab food",
            "Koh Rong fisherman boat Cambodia local",
            "Bokor Hill Station Kampot Cambodia adventure"],
  // Laos
  "LA-N":  ["Luang Prabang temple Mekong river Laos mountain landscape",
            "Luang Prabang night market street Laos",
            "Laotian street food Luang Prabang market",
            "Alms giving ceremony Luang Prabang Laos monk",
            "Kuang Si waterfall Luang Prabang Laos adventure"],
  "LA-CS": ["Vientiane That Luang temple Laos landscape",
            "Pakse street scene Laos town",
            "Laotian lap salad local food Pakse",
            "Don Det 4000 islands Laos fisherman life",
            "Khone Phapheng waterfall Mekong Laos adventure"],
  // China
  "CN-NB": ["Great Wall of China Mutianyu mountain landscape snow",
            "Beijing hutong old alley street scene China",
            "Beijing Peking duck street food China",
            "Terracotta Army Xi'an China landmark tourists",
            "Forbidden City Beijing China landmark adventure"],
  "CN-YT": ["Tiger Leaping Gorge Yunnan China mountain landscape",
            "Lijiang old town street scene China",
            "Yunnan rice noodles crossing bridge Chinese food",
            "Tibetan pilgrim Lhasa China traditional",
            "Jade Dragon Snow Mountain Lijiang China adventure"],
  "CN-SC": ["Yangshuo Guilin karst river peak China landscape",
            "Guilin riverside street scene China",
            "Guangzhou dim sum Chinese street food",
            "Zhangjiajie glass bridge China tourists adventure",
            "Yangshuo Li River boat China adventure cruise"],
  "CN-HI": ["Sanya Hainan tropical beach palm China coast",
            "Haikou old town street scene China",
            "Hainan seafood coconut Chinese food",
            "Sanya beach tourists China tropical life",
            "Yalong Bay Hainan China adventure water sports"],
  // Taiwan
  "TW-N":  ["Taipei 101 skyline night Taiwan cityscape",
            "Jiufen old street night Taiwan scene",
            "Taipei night market street food stinky tofu",
            "Shilin night market tourists Taiwan life",
            "Taroko Gorge Taiwan landscape adventure"],
  "TW-S":  ["Kenting beach sunset palm Taiwan tropical coast",
            "Kaohsiung harbor Liuhe night market Taiwan street",
            "Taiwanese oyster omelet street food Kaohsiung",
            "Kenting surf beach Taiwan life",
            "Cijin Island Kaohsiung Taiwan landmark adventure"],
  "TW-E":  ["Taroko Gorge marble canyon Taiwan landscape mountain",
            "Hualien city street scene Taiwan",
            "Taiwanese aboriginal food Hualien local",
            "Taroko gorge hiker Taiwan tourist life",
            "Qingshui Cliff Taiwan coastal adventure"],
  // Japan
  "JP-HC": ["Tokyo skyline Mount Fuji night Japan cityscape",
            "Kyoto bamboo forest Arashiyama street Japan",
            "Tokyo ramen shop Japanese street food",
            "Shibuya crossing Tokyo Japan crowds",
            "Fushimi Inari torii gates Kyoto Japan landmark"],
  "JP-HK": ["Hokkaido Sapporo snow winter mountain Japan landscape",
            "Sapporo Susukino street night Japan scene",
            "Hokkaido seafood miso ramen Japanese food",
            "Hokkaido ski resort snowboarder Japan life",
            "Hakodate night view Japan landmark adventure"],
  "JP-KO": ["Okinawa beach tropical coral Japan island",
            "Fukuoka Nakasu Yatai street food Japan night",
            "Fukuoka tonkotsu ramen Japanese street food",
            "Nagasaki peace park Japan tourists",
            "Okinawa scuba diving coral Japan adventure"],
  "JP-AL": ["Kamikochi Japanese Alps mountain river Japan landscape",
            "Takayama old town street Japan scene",
            "Hida beef Takayama Japanese local food",
            "Nikko Toshogu shrine Japan tourists",
            "Japanese Alps hiking trail Japan adventure"],
  // Philippines
  "PH-LZ": ["Banaue Batad rice terraces Philippines mountain landscape",
            "Manila Intramuros old town street Philippines",
            "Filipino street food Manila balut halo halo",
            "Sagada hanging coffin Philippines tradition",
            "Banaue rice terrace hike Philippines adventure"],
  "PH-VS": ["Boracay white beach tropical Philippines island",
            "Cebu City street scene Philippines",
            "Filipino lechon Cebu street food",
            "Bohol tarsier Philippines tourist wildlife",
            "Kawasan Falls Cebu Philippines adventure"],
  "PH-MS": ["Siargao palm island surf Philippines tropical",
            "Camiguin island street scene Philippines",
            "Filipino seafood grill Siargao food",
            "Siargao surfer cloud 9 Philippines life",
            "Camiguin Sunken Cemetery Philippines adventure"],
  "PH-PW": ["El Nido Palawan limestone lagoon Philippines tropical",
            "Coron town street scene Palawan Philippines",
            "Filipino seafood Palawan beach food",
            "Palawan fisherman boat Philippines life",
            "Puerto Princesa underground river Palawan adventure"],
  // Indonesia
  "ID-BL": ["Bali rice terrace Tegalalang Indonesia landscape",
            "Ubud market street scene Bali Indonesia",
            "Indonesian nasi goreng Bali street food",
            "Balinese Hindu temple ceremony Indonesia",
            "Mount Bromo sunrise Indonesia volcano adventure"],
  "ID-SU": ["Lake Toba Sumatra Indonesia landscape mountain",
            "Bukittinggi Minang street scene Sumatra Indonesia",
            "Indonesian rendang Padang food Sumatra",
            "Bukit Lawang orangutan Sumatra Indonesia wildlife",
            "Lake Toba boat ride Sumatra Indonesia adventure"],
  "ID-RA": ["Raja Ampat islands aerial coral lagoon Indonesia tropical",
            "Waisai town street scene Raja Ampat Indonesia",
            "Indonesian grilled fish Raja Ampat food",
            "Raja Ampat fisherman boat Papua life",
            "Raja Ampat diving coral reef Indonesia adventure"],
  // Mongolia
  "MN":    ["Mongolia Gobi Desert steppe horseman landscape",
            "Ulaanbaatar street scene Mongolia city",
            "Mongolian buuz dumpling local food",
            "Mongolian nomad horseman ger yurt life",
            "Khuvsgul Lake Mongolia horseback adventure"],
  // Georgia
  "GE-TC": ["Tbilisi old town balcony Mtkvari river Georgia landscape",
            "Tbilisi Old Town street scene Georgia",
            "Georgian khachapuri khinkali food Tbilisi",
            "Georgian supra feast toastmaster tradition",
            "Narikala Fortress Tbilisi Georgia landmark"],
  "GE-KK": ["Kakheti vineyard Caucasus Georgia wine landscape",
            "Sighnaghi old town street scene Georgia",
            "Georgian wine qvevri traditional Kakheti",
            "Georgian winemaker Kakheti tradition",
            "Sighnaghi city wall Georgia landmark adventure"],
  "GE-CM": ["Kazbegi Gergeti Trinity Church Caucasus Georgia mountain landscape",
            "Mestia Svaneti tower village street Georgia",
            "Georgian Svan cuisine Kubdari local food",
            "Svaneti tower village traditional life Georgia",
            "Ushguli hike Caucasus Georgia adventure"],
  "GE-WC": ["Batumi Black Sea coast subtropical Georgia beach",
            "Batumi boulevard street scene Georgia",
            "Georgian Adjarian khachapuri boat food",
            "Batumi seaside tourists Georgia life",
            "Kutaisi Bagrati Cathedral Georgia landmark"],
  // Kyrgyzstan
  "KG-NC": ["Ala Archa National Park mountains Kyrgyzstan landscape",
            "Bishkek city street scene Kyrgyzstan",
            "Kyrgyz plov beshbarkash local food Bishkek",
            "Kyrgyz eagle hunter traditional life",
            "Burana Tower Bishkek Kyrgyzstan landmark"],
  "KG-IK": ["Issyk-Kul lake mountain shore Kyrgyzstan landscape",
            "Karakol town street scene Kyrgyzstan",
            "Kyrgyz ashlan-fu Karakol local food",
            "Issyk-Kul fisherman boat Kyrgyz life",
            "Karakol valley hike Kyrgyzstan adventure"],
  "KG-CM": ["Song-Kul alpine lake Kyrgyzstan grassland landscape",
            "Tash Rabat yurt camp Kyrgyzstan street",
            "Kyrgyz kumis fermented mare milk food",
            "Kyrgyz nomad yurt Song-Kul life",
            "Song-Kul horseback ride Kyrgyzstan adventure"],
  "KG-SF": ["Lenin Peak base camp Kyrgyzstan mountain landscape",
            "Osh bazaar street scene Kyrgyzstan",
            "Kyrgyz plov Osh local food market",
            "Kyrgyz farmer Fergana valley life",
            "Arslanbob walnut forest Kyrgyzstan adventure"],
};

const CONCURRENCY = 6;
const INTER_CALL_DELAY_MS = 4_000; // 4s pause between calls per worker
const THEME_KEYS = ["landscape", "street", "food", "people", "adventure"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function searchImages(query, count, retries = 3) {
  const args = [
    "image-search",
    "-q", query,
    "--count", String(count),
    "--gl", "us",
    "--no-rank",
  ];
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      const backoff = 10_000 * Math.pow(2, attempt - 1);
      await sleep(backoff);
    }
    try {
      const { stdout } = await execFileAsync("z-ai", args, { timeout: 180_000, maxBuffer: 10 * 1024 * 1024 });
      const jsonStart = stdout.indexOf("{");
      if (jsonStart === -1) throw new Error(`No JSON in z-ai output: ${stdout.slice(0, 200)}`);
      const parsed = JSON.parse(stdout.slice(jsonStart));
      if (!parsed.success) throw new Error(`z-ai reported failure: ${parsed.error || "unknown"}`);
      return parsed.results.map((r) => r.original_url);
    } catch (e) {
      lastErr = e;
      const is429 = String(e.message).includes("429");
      if (!is429 && attempt >= 1) break;
    }
  }
  throw lastErr;
}

async function loadCache() {
  if (existsSync(CACHE_FILE)) {
    return JSON.parse(await readFile(CACHE_FILE, "utf8"));
  }
  return {};
}

async function saveCache(cache) {
  await mkdir(dirname(CACHE_FILE), { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify(cache, null, 2));
}

// Each region cache entry: { landscape: [url, url], street: [url], food: [url], people: [url], adventure: [url] }
// We need 6 total URLs (1 cover from landscape[0], 5 gallery: landscape[1], street[0], food[0], people[0], adventure[0]).
function isRegionComplete(entry) {
  if (!entry) return false;
  if (!Array.isArray(entry.landscape) || entry.landscape.length < 2) return false;
  for (const k of ["street", "food", "people", "adventure"]) {
    if (!Array.isArray(entry[k]) || entry[k].length < 1) return false;
  }
  return true;
}

async function main() {
  const cache = await loadCache();
  const regionIds = Object.keys(REGION_THEME_QUERIES);
  const pending = regionIds.filter((id) => !isRegionComplete(cache[id]));
  console.log(`Region images v2: ${regionIds.length} total, ${Object.keys(cache).filter(id => isRegionComplete(cache[id])).length} cached, ${pending.length} pending`);

  // Build a flat work list of (regionId, theme, query, count) tuples so workers
  // can pick up individual theme fetches rather than whole regions — better
  // load balancing when some queries are slow.
  const work = [];
  for (const id of pending) {
    const queries = REGION_THEME_QUERIES[id];
    for (let i = 0; i < THEME_KEYS.length; i++) {
      const theme = THEME_KEYS[i];
      const count = theme === "landscape" ? 2 : 1;
      work.push({ id, theme, query: queries[i], count });
    }
  }
  console.log(`Total work items: ${work.length}`);

  let done = 0;
  let failed = [];
  const queue = [...work];
  async function worker(workerId) {
    while (queue.length) {
      const item = queue.shift();
      if (!item) break;
      try {
        // Skip if this theme is already cached for this region.
        if (cache[item.id]?.[item.theme]?.length >= item.count) {
          continue;
        }
        const urls = await searchImages(item.query, item.count);
        if (!urls || urls.length < 1) throw new Error(`no URLs`);
        if (!cache[item.id]) cache[item.id] = {};
        cache[item.id][item.theme] = urls.slice(0, item.count);
        console.log(`[w${workerId}] ✓ ${item.id}.${item.theme} (${urls.length} urls) — ${++done}/${work.length}`);
      } catch (e) {
        console.error(`[w${workerId}] ✗ ${item.id}.${item.theme}: ${e.message}`);
        failed.push(`${item.id}.${item.theme}`);
      } finally {
        await saveCache(cache);
        await sleep(INTER_CALL_DELAY_MS);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i + 1)));

  const complete = Object.keys(cache).filter(id => isRegionComplete(cache[id])).length;
  console.log(`\nDone. ${complete}/${regionIds.length} regions fully cached.`);
  if (failed.length) console.log(`Failed themes: ${failed.join(", ")}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
