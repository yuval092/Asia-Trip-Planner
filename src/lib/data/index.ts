import type { DataBundle } from "@/types";
import { REGIONS } from "./regions";
import { WEATHER } from "./weather";
import { TRANSPORT } from "./transport";
import { TRANSPORT_COSTS } from "./transportCosts";
import { SOCIAL } from "./social";
import { ACTIVITY } from "./activity";
import { FESTIVALS } from "./festivals";
import { VISAS } from "./visas";
import { COSTS } from "./costs";

export const DATA_BUNDLE: DataBundle = {
  regions: REGIONS,
  weather: WEATHER,
  transport: TRANSPORT,
  transportCosts: TRANSPORT_COSTS,
  social: SOCIAL,
  activity: ACTIVITY,
  festivals: FESTIVALS,
  visas: VISAS,
  costs: COSTS,
};

export {
  REGIONS,
  WEATHER,
  TRANSPORT,
  TRANSPORT_COSTS,
  SOCIAL,
  ACTIVITY,
  FESTIVALS,
  VISAS,
  COSTS,
};

export { findVisa } from "./visas";
export { getWeather, getRegionWeather } from "./weather";
export { REGION_LIST } from "./regions";
