import type { SocialScoreRecord } from "@/types";

// Social scene data per region. See docs/data-schemas.md for the schema.
export const SOCIAL: Record<string, SocialScoreRecord> = {
  "TH-SW": {
    // Andaman coast (Phuket, Krabi, Koh Phi Phi, Koh Lanta, Khao Lak).
    // Full Moon Party belongs to TH-SE (Koh Phangan); here it's beach parties + dive crews.
    region_id: "TH-SW",
    hostel_density: 0.9,
    social_score: 0.88,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.85,
    common_nationalities: "European, Australian, British, Israeli",
    party_scene: 0.8,
    community_events: "Phi Phi beach parties, Ao Nang pub crawls, Koh Lanta dive crews, rock-climbing groups",
  },
  "TH-C": {
    region_id: "TH-C",
    hostel_density: 0.85,
    social_score: 0.75,
    solo_traveler_ratio: 0.45,
    english_prevalence: 0.8,
    common_nationalities: "European, Australian, Singaporean",
    party_scene: 0.85,
    community_events: "Khao San Road, walking tours, transit hub meetups",
  },
  "TH-N": {
    region_id: "TH-N",
    hostel_density: 0.9,
    social_score: 0.92,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.8,
    common_nationalities: "European, Australian, Israeli",
    party_scene: 0.65,
    community_events: "Trekking groups, cooking classes, scooter tours, Pai social scene",
  },
  "VN-NW": {
    region_id: "VN-NW",
    hostel_density: 0.75,
    social_score: 0.88,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.7,
    common_nationalities: "European, Australian, Korean",
    party_scene: 0.5,
    community_events: "Easy Riders scooter tours, Sapa trek groups, Ha Giang Loop crews",
  },
  "VN-C": {
    region_id: "VN-C",
    hostel_density: 0.75,
    social_score: 0.7,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.75,
    common_nationalities: "European, Australian",
    party_scene: 0.55,
    community_events: "Ha Long Bay cruises, walking tours, Old Quarter pub crawls",
  },
  "VN-DL": {
    region_id: "VN-DL",
    hostel_density: 0.55,
    social_score: 0.55,
    solo_traveler_ratio: 0.45,
    english_prevalence: 0.65,
    common_nationalities: "European, Australian",
    party_scene: 0.3,
    community_events: "Da Lat canyoneering groups, Easy Riders, motorbike loops",
  },
  "IN-LH": {
    region_id: "IN-LH",
    hostel_density: 0.7,
    social_score: 0.82,
    solo_traveler_ratio: 0.65,
    english_prevalence: 0.9,
    common_nationalities: "Israeli, European, Australian",
    party_scene: 0.55,
    community_events: "Kasol Israeli scene, Manali trek groups, yoga, Parvati Valley",
  },
  "IN-HH": {
    region_id: "IN-HH",
    hostel_density: 0.55,
    social_score: 0.65,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.85,
    common_nationalities: "European, Israeli, Australian",
    party_scene: 0.3,
    community_events: "Leh trek groups, motorcycle crews, monastery visits",
  },
  "NP-HC": {
    region_id: "NP-HC",
    hostel_density: 0.8,
    social_score: 0.72,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.85,
    common_nationalities: "European, Australian, Israeli",
    party_scene: 0.5,
    community_events: "Thamel nightlife, trek prep groups, walking tours",
  },
  "NP-HT": {
    // Himalayas - Trekking Areas — keep first definition (Pokhara/Lakeside scene).
    region_id: "NP-HT",
    hostel_density: 0.8,
    social_score: 0.85,
    solo_traveler_ratio: 0.6,
    english_prevalence: 0.85,
    common_nationalities: "European, Australian, Israeli",
    party_scene: 0.55,
    community_events: "Lakeside trek partners, yoga, paragliding, pub crawls",
  },
  "NP-ST": {
    region_id: "NP-ST",
    hostel_density: 0.4,
    social_score: 0.45,
    solo_traveler_ratio: 0.4,
    english_prevalence: 0.7,
    common_nationalities: "European, Australian",
    party_scene: 0.15,
    community_events: "Safari groups, wildlife lodge meetups, jungle walks",
  },
  "PH-PW": {
    region_id: "PH-PW",
    hostel_density: 0.7,
    social_score: 0.8,
    solo_traveler_ratio: 0.6,
    english_prevalence: 0.95,
    common_nationalities: "European, Australian, American",
    party_scene: 0.7,
    community_events: "Island hopping crews, diving groups, El Nido beach parties",
  },
  "PH-VS": {
    region_id: "PH-VS",
    hostel_density: 0.7,
    social_score: 0.78,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.95,
    common_nationalities: "European, Australian, American",
    party_scene: 0.65,
    community_events: "Canyoneering tours, Bohol trips, Moalboal dive groups",
  },
  "PH-MS": {
    region_id: "PH-MS",
    hostel_density: 0.75,
    social_score: 0.85,
    solo_traveler_ratio: 0.65,
    english_prevalence: 0.95,
    common_nationalities: "European, Australian, American",
    party_scene: 0.85,
    community_events: "Surf crews, island parties, full moon nights, Bali-inspired vibe",
  },
  "JP-HC": {
    // Honshu central cities (Tokyo, Osaka, Kyoto, Hiroshima, Nara).
    // Asakusa (Tokyo) has dense backpacker hostel cluster; Shibuya/Shinjuku nightlife is significant.
    region_id: "JP-HC",
    hostel_density: 0.65,
    social_score: 0.6,
    solo_traveler_ratio: 0.4,
    english_prevalence: 0.6,
    common_nationalities: "European, American, Australian, East Asian",
    party_scene: 0.6,
    community_events: "Asakusa hostel socials, Osaka food tours, Kyoto temple walks, Shibuya nightlife",
  },
  "JP-AL": {
    region_id: "JP-AL",
    hostel_density: 0.45,
    social_score: 0.4,
    solo_traveler_ratio: 0.3,
    english_prevalence: 0.55,
    common_nationalities: "European, Australian",
    party_scene: 0.2,
    community_events: "Hiking groups, onsen towns; very isolated",
  },
  "ID-BL": {
    // Bali, Java and Lombok — keep first definition (Ubud/Canggu scene).
    region_id: "ID-BL",
    hostel_density: 0.85,
    social_score: 0.78,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.9,
    common_nationalities: "European, Australian, American",
    party_scene: 0.85,
    community_events: "Ubud nomad scene, Canggu surf, beach clubs, yoga",
  },
  MN: {
    region_id: "MN",
    hostel_density: 0.2,
    social_score: 0.4,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.5,
    common_nationalities: "European, Australian",
    party_scene: 0.15,
    community_events: "Organized ger-camp tours dominate; few solo travelers",
  },
  "CN-YT": {
    region_id: "CN-YT",
    hostel_density: 0.3,
    social_score: 0.35,
    solo_traveler_ratio: 0.4,
    english_prevalence: 0.25,
    common_nationalities: "European, Israeli",
    party_scene: 0.2,
    community_events: "Very few Western backpackers; language barrier",
  },
  "TW-N": {
    region_id: "TW-N",
    hostel_density: 0.55,
    social_score: 0.55,
    solo_traveler_ratio: 0.45,
    english_prevalence: 0.85,
    common_nationalities: "European, Australian, American",
    party_scene: 0.4,
    community_events: "Taipei expat scene, hiking groups, night market crawls",
  },
  "LK-SW": {
    region_id: "LK-SW",
    hostel_density: 0.65,
    social_score: 0.72,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.85,
    common_nationalities: "European, Australian, Israeli",
    party_scene: 0.5,
    community_events: "South coast surf crews, hill country tea tours, Mirissa social",
  },

  // ── v4.0 beta regions (12 new) ────────────────────────────────────────
  "LA-N": {
    region_id: "LA-N",
    hostel_density: 0.55,
    social_score: 0.65,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.45,
    common_nationalities: "French, European, Australian",
    party_scene: 0.4,
    community_events: "Mekong slow-boat crews, trekking groups, Luang Prabang social hostels",
  },
  "KH-AS": {
    region_id: "KH-AS",
    hostel_density: 0.6,
    social_score: 0.72,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.6,
    common_nationalities: "European, Australian, American",
    party_scene: 0.55,
    community_events: "Siem Reap Pub Street, Angkor sunrise groups, tuk-tuk tours",
  },
  "GE-TC": {
    region_id: "GE-TC",
    hostel_density: 0.6,
    social_score: 0.72,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.55,
    common_nationalities: "European, Israeli, Russian",
    party_scene: 0.55,
    community_events: "Tbilisi wine bars, Caucasus trek groups, Old Town pub crawls",
  },
  "KG-SF": {
    region_id: "KG-SF",
    hostel_density: 0.3,
    social_score: 0.45,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.35,
    common_nationalities: "European, Russian, Australian",
    party_scene: 0.2,
    community_events: "Pamir Highway shared 4x4 crews, Osh hostel meetups, yurt camp groups",
  },
  "IN-AN": {
    region_id: "IN-AN",
    hostel_density: 0.35,
    social_score: 0.5,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.8,
    common_nationalities: "European, Australian, Israeli",
    party_scene: 0.3,
    community_events: "Shillong music scene, root-bridge trekkers, hostel socials",
  },
  "TW-E": {
    region_id: "TW-E",
    hostel_density: 0.5,
    social_score: 0.55,
    solo_traveler_ratio: 0.45,
    english_prevalence: 0.75,
    common_nationalities: "European, Australian, American",
    party_scene: 0.35,
    community_events: "Taroko hiking crews, east-coast cycling groups, Hualien night-market crawls",
  },
  "PH-LZ": {
    region_id: "PH-LZ",
    hostel_density: 0.4,
    social_score: 0.6,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.9,
    common_nationalities: "European, Australian, American",
    party_scene: 0.4,
    community_events: "Banaue trek crews, Sagada caving groups, Vigan walking tours",
  },

  // ── v5.0 — 10 new regions (15-country expansion) ─────────────────────
  "IN-NP": {
    // Rajasthan — popular tourist trail, social hostels in Jaipur/Pushkar/Udaipur.
    region_id: "IN-NP",
    hostel_density: 0.65,
    social_score: 0.7,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.85,
    common_nationalities: "European, Israeli, Australian",
    party_scene: 0.55,
    community_events: "Pushkar traveler scene, Jaipur heritage walks, Jaisalmer desert camps",
  },
  "IN-SI": {
    // South India (Kerala + Goa) — keep first definition (Kerala backwaters scene).
    region_id: "IN-SI",
    hostel_density: 0.6,
    social_score: 0.65,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.9,
    common_nationalities: "European, Australian, Israeli",
    party_scene: 0.4,
    community_events: "Varkala beach scene, Ayurveda groups, Munnar tea tours",
  },
  "LK-HC": {
    // Sri Lanka Hill Country — social hostels in Ella/Kandy, train trips.
    region_id: "LK-HC",
    hostel_density: 0.55,
    social_score: 0.7,
    solo_traveler_ratio: 0.55,
    english_prevalence: 0.85,
    common_nationalities: "European, Australian, Israeli",
    party_scene: 0.4,
    community_events: "Ella backpacker scene, Kandy temple visits, train-trip crews",
  },
  "LA-CS": {
    // Southern Laos — quiet, laid-back, smaller backpacker scene.
    region_id: "LA-CS",
    hostel_density: 0.4,
    social_score: 0.6,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.4,
    common_nationalities: "French, European, Australian",
    party_scene: 0.3,
    community_events: "Don Det hammock scene, Bolaven Plateau motorbike crews, Pakse hostel meetups",
  },
  "CN-SC": {
    // Sichuan — growing backpacker scene in Chengdu; less-traveled than Yunnan.
    region_id: "CN-SC",
    hostel_density: 0.45,
    social_score: 0.55,
    solo_traveler_ratio: 0.45,
    english_prevalence: 0.35,
    common_nationalities: "European, Israeli, American",
    party_scene: 0.35,
    community_events: "Chengdu hostel meetups, panda volunteer groups, hotpot tours",
  },
  "CN-NB": {
    // Xinjiang — very few Western backpackers, language barrier, political sensitivity.
    region_id: "CN-NB",
    hostel_density: 0.25,
    social_score: 0.35,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.25,
    common_nationalities: "European, Russian",
    party_scene: 0.15,
    community_events: "Kashgar Old City bazaar, Karakoram Highway 4x4 crews, Uyghur tea-house meetups",
  },
  // JP-HC (Honshu - Central Cities, includes Tokyo) — already defined above; the
  // later Tokyo-specific duplicate was removed to avoid shadowing it.
  "JP-HK": {
    // Hokkaido — outdoors-focused, fewer backpackers than Tokyo/Kyoto.
    region_id: "JP-HK",
    hostel_density: 0.4,
    social_score: 0.45,
    solo_traveler_ratio: 0.35,
    english_prevalence: 0.45,
    common_nationalities: "European, Australian, American",
    party_scene: 0.3,
    community_events: "Daisetsuzan hiking crews, Niseko ski seasons, Sapporo beer-garden meetups",
  },
  "KH-SC": {
    // Phnom Penh & south coast — capital transit hub + beach parties.
    region_id: "KH-SC",
    hostel_density: 0.65,
    social_score: 0.75,
    solo_traveler_ratio: 0.5,
    english_prevalence: 0.65,
    common_nationalities: "European, Australian, American",
    party_scene: 0.7,
    community_events: "Phnom Penh riverside bars, Otres beach parties, Kampot expat scene",
  },
  // ── v7: Social for new regions ─────────────────────────────────────────
  "TH-SE": {
    // Gulf of Thailand islands (Koh Samui, Koh Phangan, Koh Tao). Home of the Full Moon Party.
    region_id: "TH-SE", hostel_density: 0.9, social_score: 0.92, solo_traveler_ratio: 0.55,
    english_prevalence: 0.85, common_nationalities: "European, Australian, British, Israeli",
    party_scene: 0.95, community_events: "Full Moon Party, Half Moon Party, jungle parties, Koh Tao dive crews, Koh Samui beach clubs",
  },
  "TH-IS": {
    // Isan (Nong Khai, Chiang Khan). Rural, off-the-beaten-path, few Western backpackers.
    region_id: "TH-IS", hostel_density: 0.35, social_score: 0.45, solo_traveler_ratio: 0.5,
    english_prevalence: 0.45, common_nationalities: "European, Thai domestic tourists",
    party_scene: 0.25, community_events: "Slow Mekong travel, Chiang Khan homestays, Nong Khai riverside cafes",
  },
  "VN-NE": {
    // North-East Vietnam (Ha Long Bay, Cat Ba, Cao Bang). Cruise-based socializing.
    region_id: "VN-NE", hostel_density: 0.65, social_score: 0.7, solo_traveler_ratio: 0.5,
    english_prevalence: 0.65, common_nationalities: "European, Australian, Korean",
    party_scene: 0.55, community_events: "Ha Long Bay cruise crews, Cat Ba island hostels, Ban Gioc waterfall trips",
  },
  "VN-NP": {
    // Northern Plains (Hanoi, Tam Coc, Ninh Binh). Major backpacker hub on the Vietnam loop.
    region_id: "VN-NP", hostel_density: 0.8, social_score: 0.78, solo_traveler_ratio: 0.5,
    english_prevalence: 0.75, common_nationalities: "European, Australian, Korean",
    party_scene: 0.65, community_events: "Hanoi Old Quarter pub crawls, Ninh Binh bike crews, walking tours, Bia Hoi corners",
  },
  "VN-PN": {
    // Phong Nha - cave country. Small but tightly knit backpacker scene.
    region_id: "VN-PN", hostel_density: 0.55, social_score: 0.7, solo_traveler_ratio: 0.5,
    english_prevalence: 0.7, common_nationalities: "European, Australian, American",
    party_scene: 0.55, community_events: "Phong Nha cave tour crews, Easy Riders, jungle trekking groups, hostel BBQ nights",
  },
  "VN-S": {
    // South Vietnam (Ho Chi Minh City, Mui Ne, Mekong Delta). Major transit + party hub.
    region_id: "VN-S", hostel_density: 0.8, social_score: 0.78, solo_traveler_ratio: 0.5,
    english_prevalence: 0.75, common_nationalities: "European, Australian, American",
    party_scene: 0.7, community_events: "Bui Vien Street nightlife, Mekong Delta tours, motorbike crews, Mui Ne kitesurf groups",
  },
  "VN-PQ": {
    // Phu Quoc island - beach resorts + growing backpacker hostel scene.
    region_id: "VN-PQ", hostel_density: 0.65, social_score: 0.7, solo_traveler_ratio: 0.5,
    english_prevalence: 0.7, common_nationalities: "European, Australian, Korean",
    party_scene: 0.6, community_events: "Beach clubs, sunset parties, snorkel crews, hostel social nights",
  },
  // LK-SW already has a researched entry above; the v7 generic duplicate was removed.
  "LK-EC": {
    // East Coast (Arugam Bay, Trincomalee, Passikudah). Surf scene peaks Apr-Sep.
    region_id: "LK-EC", hostel_density: 0.55, social_score: 0.7, solo_traveler_ratio: 0.55,
    english_prevalence: 0.75, common_nationalities: "European, Australian, Israeli",
    party_scene: 0.55, community_events: "Arugam Bay surf crews, beach parties, Trincomalee whale-watching groups",
  },
  "LK-CT": {
    // Cultural Triangle (Sigiriya, Dambulla, Anuradhapura, Polonnaruwa). Cultural, not party.
    region_id: "LK-CT", hostel_density: 0.45, social_score: 0.55, solo_traveler_ratio: 0.45,
    english_prevalence: 0.7, common_nationalities: "European, Australian, American",
    party_scene: 0.25, community_events: "Sigiriya climb groups, ancient-city tours, Dambulla cave visits",
  },
  "KH-PP": {
    // Phnom Penh - capital, transit hub, riverside nightlife.
    region_id: "KH-PP", hostel_density: 0.75, social_score: 0.75, solo_traveler_ratio: 0.5,
    english_prevalence: 0.7, common_nationalities: "European, Australian, American",
    party_scene: 0.7, community_events: "Riverside bars, Mad Monkey hostels, walking tours, Killing Fields groups",
  },
  "CN-HI": {
    // Hainan (Sanya, Haikou). Mostly domestic + Russian tourists; few Western backpackers.
    region_id: "CN-HI", hostel_density: 0.3, social_score: 0.4, solo_traveler_ratio: 0.4,
    english_prevalence: 0.35, common_nationalities: "Russian, Chinese domestic tourists",
    party_scene: 0.45, community_events: "Sanya beach resorts, Russian tourist hubs, Haikou night markets",
  },
  "TW-S": {
    // Southern Taiwan (Kaohsiung, Kenting, Tainan). Kenting is the beach/party spot.
    region_id: "TW-S", hostel_density: 0.5, social_score: 0.55, solo_traveler_ratio: 0.45,
    english_prevalence: 0.75, common_nationalities: "European, American, Taiwanese diaspora",
    party_scene: 0.45, community_events: "Kenting beach trips, Kaohsiung night markets, Tainan food tours",
  },
  "JP-KO": {
    // Kyushu and Okinawa (Fukuoka, Nagasaki, Okinawa). Niche but growing backpacker scene.
    region_id: "JP-KO", hostel_density: 0.5, social_score: 0.55, solo_traveler_ratio: 0.4,
    english_prevalence: 0.55, common_nationalities: "European, American, Australian",
    party_scene: 0.45, community_events: "Okinawa beach hostels, Fukuoka yatai food stalls, Nagasaki walking tours",
  },
  "ID-SU": {
    // Sumatra (Medan, Bukittinggi, Lake Toba, Bukit Lawang). Small, chilled backpacker scene.
    region_id: "ID-SU", hostel_density: 0.5, social_score: 0.6, solo_traveler_ratio: 0.55,
    english_prevalence: 0.6, common_nationalities: "European, Australian, American",
    party_scene: 0.35, community_events: "Bukit Lawang orangutan trek groups, Lake Toba chill scene, Bukittinggi hostel meetups",
  },
  "ID-RA": {
    // Raja Ampat - remote dive destination, homestays not hostels, no real backpacker hub.
    region_id: "ID-RA", hostel_density: 0.2, social_score: 0.3, solo_traveler_ratio: 0.4,
    english_prevalence: 0.45, common_nationalities: "European, Australian, American divers",
    party_scene: 0.1, community_events: "Dive-boat crews, homestay meetups; very limited backpacker infrastructure",
  },
  "GE-KK": {
    // Kakheti (Sighnaghi, Telavi). Wine region, mostly day-trippers from Tbilisi.
    region_id: "GE-KK", hostel_density: 0.4, social_score: 0.5, solo_traveler_ratio: 0.45,
    english_prevalence: 0.5, common_nationalities: "European, Israeli, Russian",
    party_scene: 0.35, community_events: "Sighnaghi wine tours, Telavi guesthouses, family-winery visits",
  },
  "GE-CM": {
    // Caucasus Mountains (Kazbegi, Mestia, Ushguli). Trekking-focused, remote.
    region_id: "GE-CM", hostel_density: 0.35, social_score: 0.45, solo_traveler_ratio: 0.45,
    english_prevalence: 0.45, common_nationalities: "European, Israeli, Russian",
    party_scene: 0.2, community_events: "Kazbegi hike groups, Svaneti village homestays, 4x4 crews to Ushguli",
  },
  "GE-WC": {
    // West Coast and Adjara (Batumi, Kutaisi). Batumi beach parties, Kutaisi hostel scene.
    region_id: "GE-WC", hostel_density: 0.6, social_score: 0.7, solo_traveler_ratio: 0.5,
    english_prevalence: 0.6, common_nationalities: "European, Israeli, Russian",
    party_scene: 0.65, community_events: "Batumi beach clubs, Kutaisi backpacker hostels, Black Sea nightlife",
  },
  "KG-NC": {
    // North and Chuy Valley (Bishkek, Ala Archa). Capital hub, small expat scene.
    region_id: "KG-NC", hostel_density: 0.5, social_score: 0.55, solo_traveler_ratio: 0.5,
    english_prevalence: 0.45, common_nationalities: "European, Russian, American",
    party_scene: 0.35, community_events: "Bishkek hostel meetups, Ala Archa day hikes, expat bars",
  },
  "KG-IK": {
    // Issyk-Kul (Karakol, Cholpon-Ata). Summer trekking/beach, winter ski.
    region_id: "KG-IK", hostel_density: 0.45, social_score: 0.55, solo_traveler_ratio: 0.5,
    english_prevalence: 0.45, common_nationalities: "European, Russian, Israeli",
    party_scene: 0.3, community_events: "Karakol trekking crews, Issyk-Kul summer beach scene, winter ski groups",
  },
  "KG-CM": {
    // Central Mountains (Song-Kul, Naryn). Very remote, yurt camps, horse treks.
    region_id: "KG-CM", hostel_density: 0.25, social_score: 0.4, solo_traveler_ratio: 0.5,
    english_prevalence: 0.35, common_nationalities: "European, Russian",
    party_scene: 0.1, community_events: "Song-Kul yurt camps, horse-trekking crews; very isolated",
  },
};
