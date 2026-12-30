import type {
  Centavos,
  DiscountType,
  FareQuote,
  FareRule,
  PublishedFare,
  RideMode,
  TricycleMatrix,
} from '@biyaheko/fare-engine';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Place extends LatLng {
  label: string;
}

export type LandmarkRelation = 'front' | 'across' | 'beside' | 'near' | 'inside';

export interface Stop extends LatLng {
  id: string;
  name: string;
  /**
   * The landmark people use to find the loading point, e.g. "Jollibee Bankerohan".
   * Combined with `landmarkRelation` into "sa tapat ng Jollibee Bankerohan" (F2).
   */
  landmark: string;
  landmarkRelation: LandmarkRelation;
  isTerminal?: boolean;
  /** City or town the stop is in, shown in search results across the region. */
  area?: string;
}

export interface Landmark extends LatLng {
  id: string;
  name: string;
  category: string;
  /** Alternative names people type: "SM Ecoland", "Ecoland SM". */
  aliases?: string[];
  /** City or town, shown in search results across the region. */
  area?: string;
}

export interface Route {
  id: string;
  code: string;
  /** Text on the vehicle's signboard, e.g. "Toril – Bankerohan". */
  signboard: string;
  mode: RideMode;
  /** Stop ids in travel order. */
  stopIds: string[];
  /** Most jeep routes run both ways along the same stops. */
  bidirectional: boolean;
  headwayPeakMin: number;
  fareRuleId: string;
  verifiedAt: string | null;
  /**
   * Road geometry in travel order as [lat, lng] pairs (simplified). Used to draw the route on the
   * map and to detect when a rider leaves it. Without it, the line goes stop to stop.
   */
  shape?: Array<[number, number]>;
  /** Road kilometres from the first stop to each stop, measured along the full road geometry. */
  stopKm?: number[];
  /** Typical speed when it differs from the mode default (intercity buses on highways). */
  speedKmh?: number;
  /**
   * Where the data came from: field survey, OpenStreetMap, reported by news or schedule sites
   * (the road between terminals is traced, not surveyed), or illustrative sample.
   */
  source?: 'survey' | 'osm' | 'reported' | 'sample';
  /** Page that reports the service, for `source: 'reported'`. */
  sourceUrl?: string;
  operator?: string;
  intercity?: boolean;
}

export interface CityPackMeta {
  cityId: string;
  cityName: string;
  version: number;
  generatedAt: string;
  /** True while the data is illustrative and not field-verified. */
  sample: boolean;
  notice: string;
  kind?: 'city' | 'intercity' | 'region';
  region?: string;
  province?: string;
  center?: LatLng;
  radiusKm?: number;
  /** Data licence credit that must be shown, e.g. "© OpenStreetMap contributors". */
  attribution?: string;
}

export interface CityPack {
  meta: CityPackMeta;
  stops: Stop[];
  routes: Route[];
  landmarks: Landmark[];
  fareRules: FareRule[];
  /** The LGU's tricycle fare matrix (empty zones when not yet encoded). */
  tricycle: TricycleMatrix;
  /** Region packs carry one matrix per LGU; the planner checks all of them. */
  tricycles?: TricycleMatrix[];
  /** Operator fares for long-distance pairs, used instead of the per-km estimate. */
  publishedFares?: PublishedFare[];
}

export type SortBy = 'cheapest' | 'fastest' | 'fewest_transfers';

export interface PlanOptions {
  sort?: SortBy;
  discount?: DiscountType;
  maxTransfers?: number;
  /** Longest walk to the first stop / from the last stop, metres. */
  maxWalkM?: number;
  /** Longest walk when changing vehicles, metres. */
  maxTransferWalkM?: number;
  limit?: number;
}

export interface WalkLeg {
  kind: 'walk';
  from: Place;
  to: Place;
  meters: number;
  minutes: number;
}

export interface RideLeg {
  kind: 'ride';
  mode: RideMode;
  routeId: string;
  signboard: string;
  /** Last stop in the direction of travel: "papuntang Bankerohan". */
  headsign: string;
  /** Along the route's stop list, or back from its last stop. */
  direction: 'forward' | 'reverse';
  board: Stop;
  alight: Stop;
  /** Stops passed between boarding and alighting (exclusive). */
  intermediateStops: Stop[];
  km: number;
  waitMinutes: number;
  rideMinutes: number;
  fare: FareQuote;
  /** Published air-con fare for the same pair, when the bus class of this route is not known. */
  airconFare?: FareQuote;
  verifiedAt: string | null;
  source?: Route['source'];
  operator?: string;
}

export interface TricycleLeg {
  kind: 'tricycle';
  from: Place;
  to: Place;
  fromZoneId: string;
  toZoneId: string;
  fromZoneName: string;
  toZoneName: string;
  km: number;
  minutes: number;
  fare: FareQuote;
  /** No ordinance encoded for this area: the fare is a rough estimate, not an official fare. */
  estimated?: boolean;
}

export type Leg = WalkLeg | RideLeg | TricycleLeg;

export interface Itinerary {
  id: string;
  legs: Leg[];
  totalMinutes: number;
  totalFare: Centavos;
  regularFare: Centavos;
  transfers: number;
  walkMeters: number;
  /** True if any fare in this itinerary comes from sample data. */
  sampleData: boolean;
}
