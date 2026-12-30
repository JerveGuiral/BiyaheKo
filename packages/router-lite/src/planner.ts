import {
  computeDistanceFare,
  findPublishedFare,
  publishedFareQuote,
  tricycleDistanceFare,
  tricycleFare,
  tricycleRuleCovers,
  zoneForPoint,
  type Centavos,
  type DiscountType,
  type FareQuote,
  type FareRule,
  type TricycleMatrix,
} from '@biyaheko/fare-engine';
import { haversineM, minutesFor, ROAD_FACTOR, SPEED_KMH, walkMeters } from './geo';
import type {
  CityPack,
  Itinerary,
  Leg,
  Place,
  PlanOptions,
  Route,
  SortBy,
  Stop,
  TricycleLeg,
  WalkLeg,
} from './types';

/** A route in one direction of travel. */
interface Pattern {
  route: Route;
  stops: Stop[];
  /** Road kilometres from the first stop to stop i. */
  cumKm: number[];
  headsign: string;
  direction: 'forward' | 'reverse';
}

interface PackIndex {
  stopsById: Map<string, Stop>;
  rulesById: Map<string, FareRule>;
  patternsByStop: Map<string, Array<{ pattern: Pattern; idx: number }>>;
  /** Stops within transfer walking distance of each stop (including itself at 0 m). */
  neighbours: Map<string, Array<{ stop: Stop; meters: number }>>;
  neighbourRadius: number;
}

interface Label {
  minutes: number;
  fare: Centavos;
  regular: Centavos;
  walkM: number;
  legs: Leg[];
  routeIds: string[];
  sample: boolean;
}

const TRANSFER_PENALTY_MIN = 2;
const MAX_LABELS_PER_STOP = 8;
const MIN_WALK_LEG_M = 30;
const TRICYCLE_MAX_KM = 6;
/** Tricycles serve short local trips. Past this, a direct ride is offered only when nothing else goes there. */
const TRICYCLE_HOP_KM = 3;
/** Getting to a bus terminal is worth a longer tricycle (or taxi) ride than a hop across town. */
const TERMINAL_ACCESS_MAX_KM = 12;
const WALK_ONLY_MAX_M = 1500;

const indexCache = new WeakMap<CityPack, PackIndex>();

/** Buckets points into square cells about `cellM` metres wide. */
function buildGrid<T extends { lat: number; lng: number }>(items: T[], cellM: number) {
  const deg = cellM / 111_000;
  const key = (lat: number, lng: number) => `${Math.floor(lat / deg)}:${Math.floor(lng / deg)}`;
  const cells = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it.lat, it.lng);
    const list = cells.get(k);
    if (list) list.push(it);
    else cells.set(k, [it]);
  }
  return {
    near(p: { lat: number; lng: number }): T[] {
      const cy = Math.floor(p.lat / deg);
      const cx = Math.floor(p.lng / deg);
      const out: T[] = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.push(...(cells.get(`${cy + dy}:${cx + dx}`) ?? []));
      return out;
    },
  };
}

/** Rough tricycle fare for LGUs whose ordinance is not encoded yet. Always flagged as an estimate. */
const TRICYCLE_ESTIMATE: FareRule = {
  id: 'tricycle-estimate',
  mode: 'jeep',
  baseFare: 1500,
  baseKm: 4,
  perKm: 100,
  discountPct: 20,
  rounding: 'up_peso',
  legalBasis: 'ESTIMATE only, based on the General Santos fare – no tricycle fare found for this area, ask the driver first',
  effectiveFrom: 'n/a',
  sample: true,
  evidence: 'estimate',
};

export function hasTricycleFares(m: TricycleMatrix): boolean {
  return m.zones.length > 0 || Boolean(m.distanceRule);
}

function matricesOf(pack: CityPack): TricycleMatrix[] {
  return pack.tricycles ?? (hasTricycleFares(pack.tricycle) ? [pack.tricycle] : []);
}

function buildPatterns(route: Route, stopsById: Map<string, Stop>): Pattern[] {
  const stops = route.stopIds.map((id) => {
    const s = stopsById.get(id);
    if (!s) throw new Error(`Route ${route.id} references unknown stop ${id}`);
    return s;
  });
  const make = (seq: Stop[], direction: 'forward' | 'reverse'): Pattern => {
    const cumKm = [0];
    for (let i = 1; i < seq.length; i++) {
      cumKm.push(cumKm[i - 1]! + (haversineM(seq[i - 1]!, seq[i]!) * ROAD_FACTOR) / 1000);
    }
    // Long routes bend a lot: measured road distance beats the straight-line estimate.
    const measured = route.stopKm;
    if (measured?.length === seq.length) {
      const total = measured[measured.length - 1]!;
      for (let i = 0; i < seq.length; i++) cumKm[i] = direction === 'forward' ? measured[i]! : total - measured[seq.length - 1 - i]!;
    }
    return { route, stops: seq, cumKm, headsign: seq[seq.length - 1]!.name, direction };
  };
  const out = [make(stops, 'forward')];
  if (route.bidirectional) out.push(make([...stops].reverse(), 'reverse'));
  return out;
}

export function indexPack(pack: CityPack, transferRadiusM = 400): PackIndex {
  const cached = indexCache.get(pack);
  if (cached && cached.neighbourRadius === transferRadiusM) return cached;

  const stopsById = new Map(pack.stops.map((s) => [s.id, s]));
  const rulesById = new Map(pack.fareRules.map((r) => [r.id, r]));
  const patternsByStop = new Map<string, Array<{ pattern: Pattern; idx: number }>>();
  for (const route of pack.routes) {
    for (const pattern of buildPatterns(route, stopsById)) {
      pattern.stops.forEach((s, idx) => {
        const list = patternsByStop.get(s.id) ?? [];
        list.push({ pattern, idx });
        patternsByStop.set(s.id, list);
      });
    }
  }
  // Spatial grid: only compare stops in neighbouring cells (O(n) instead of O(n²) for a region).
  const grid = buildGrid(pack.stops, transferRadiusM);
  const neighbours = new Map<string, Array<{ stop: Stop; meters: number }>>();
  for (const a of pack.stops) {
    const list: Array<{ stop: Stop; meters: number }> = [];
    for (const b of grid.near(a)) {
      const m = a.id === b.id ? 0 : walkMeters(a, b);
      if (m <= transferRadiusM) list.push({ stop: b, meters: m });
    }
    neighbours.set(a.id, list);
  }
  const idx: PackIndex = {
    stopsById,
    rulesById,
    patternsByStop,
    neighbours,
    neighbourRadius: transferRadiusM,
  };
  indexCache.set(pack, idx);
  return idx;
}

const stopPlace = (s: Stop): Place => ({ lat: s.lat, lng: s.lng, label: s.name });

function walkLeg(from: Place, to: Place, meters?: number): WalkLeg {
  const m = meters ?? walkMeters(from, to);
  return { kind: 'walk', from, to, meters: Math.round(m), minutes: minutesFor(m / 1000, SPEED_KMH.walk) };
}

function tricycleLeg(
  pack: CityPack,
  from: Place,
  to: Place,
  discount: DiscountType,
  estimate = true,
  maxKm = TRICYCLE_MAX_KM,
): TricycleLeg | undefined {
  const km = (haversineM(from, to) * ROAD_FACTOR) / 1000;
  if (km > maxKm) return undefined;
  let matched = false;
  for (const matrix of matricesOf(pack)) {
    const fz = zoneForPoint(matrix, from.lat, from.lng);
    const tz = zoneForPoint(matrix, to.lat, to.lng);
    if (!fz && !tz) continue;
    matched = true;
    if (!fz || !tz) continue;
    const fare = tricycleFare(matrix, fz.id, tz.id, discount);
    if (!fare) continue;
    return {
      kind: 'tricycle',
      from,
      to,
      fromZoneId: fz.id,
      toZoneId: tz.id,
      fromZoneName: fz.name,
      toZoneName: tz.name,
      km,
      // Tricycles usually wait for passengers at a terminal: add a few minutes.
      minutes: minutesFor(km, SPEED_KMH.tricycle) + 3,
      fare,
    };
  }
  // LGUs with a distance-based ordinance: both ends must be inside the LGU's area.
  for (const matrix of matricesOf(pack)) {
    if (!tricycleRuleCovers(matrix, from.lat, from.lng) || !tricycleRuleCovers(matrix, to.lat, to.lng)) continue;
    const fare = tricycleDistanceFare(matrix, km, discount);
    if (!fare || km < 0.4) return undefined;
    return {
      kind: 'tricycle',
      from,
      to,
      fromZoneId: matrix.lguId,
      toZoneId: matrix.lguId,
      fromZoneName: from.label,
      toZoneName: to.label,
      km,
      minutes: minutesFor(km, SPEED_KMH.tricycle) + 3,
      fare,
    };
  }
  // Inside an LGU that has a matrix but no row for this trip: don't invent a fare there (except
  // to reach a bus terminal, which the matrix rarely covers and which is otherwise unreachable).
  if ((matched && maxKm <= TRICYCLE_MAX_KM) || !estimate || km < 0.4) return undefined;
  return {
    kind: 'tricycle',
    from,
    to,
    fromZoneId: 'estimate',
    toZoneId: 'estimate',
    fromZoneName: from.label,
    toZoneName: to.label,
    km,
    minutes: minutesFor(km, SPEED_KMH.tricycle) + 3,
    fare: computeDistanceFare(TRICYCLE_ESTIMATE, km, discount),
    estimated: true,
  };
}

/** The operator's published fare when there is one for this pair, otherwise the distance rule. */
function rideFare(
  pack: CityPack,
  route: Route,
  rule: FareRule,
  board: Stop,
  alight: Stop,
  km: number,
  discount: DiscountType,
): { fare: FareQuote; airconFare?: FareQuote } {
  const byDistance = computeDistanceFare(rule, km, discount);
  if (!route.intercity || (route.mode !== 'bus' && route.mode !== 'bus_aircon')) return { fare: byDistance };
  const published = findPublishedFare(pack.publishedFares, board.area, alight.area, 'bus_aircon');
  if (!published) return { fare: byDistance };
  const quote = publishedFareQuote(published, discount, km);
  return route.mode === 'bus_aircon' ? { fare: quote } : { fare: byDistance, airconFare: quote };
}

function legCost(leg: Leg): { minutes: number; fare: number; regular: number; walkM: number; sample: boolean } {
  switch (leg.kind) {
    case 'walk':
      return { minutes: leg.minutes, fare: 0, regular: 0, walkM: leg.meters, sample: false };
    case 'tricycle':
      return { minutes: leg.minutes, fare: leg.fare.amount, regular: leg.fare.regular, walkM: 0, sample: leg.fare.sample };
    case 'ride':
      return {
        minutes: leg.waitMinutes + leg.rideMinutes,
        fare: leg.fare.amount,
        regular: leg.fare.regular,
        walkM: 0,
        sample: leg.fare.sample,
      };
  }
}

function extend(label: Label, leg: Leg, extraMinutes = 0, routeId?: string): Label {
  const c = legCost(leg);
  return {
    minutes: label.minutes + c.minutes + extraMinutes,
    fare: label.fare + c.fare,
    regular: label.regular + c.regular,
    walkM: label.walkM + c.walkM,
    legs: [...label.legs, leg],
    routeIds: routeId ? [...label.routeIds, routeId] : label.routeIds,
    sample: label.sample || c.sample,
  };
}

const EMPTY: Label = { minutes: 0, fare: 0, regular: 0, walkM: 0, legs: [], routeIds: [], sample: false };

/** Insert keeping only labels not dominated on (minutes, fare). */
function addPareto(map: Map<string, Label[]>, stopId: string, label: Label): void {
  const list = map.get(stopId) ?? [];
  for (const l of list) {
    if (l.minutes <= label.minutes && l.fare <= label.fare) return;
  }
  const kept = list.filter((l) => !(label.minutes <= l.minutes && label.fare <= l.fare));
  kept.push(label);
  if (kept.length > MAX_LABELS_PER_STOP) {
    kept.sort((a, b) => a.minutes - b.minutes);
    kept.length = MAX_LABELS_PER_STOP;
  }
  map.set(stopId, kept);
}

function toItinerary(label: Label): Itinerary {
  const rides = label.legs.filter((l) => l.kind !== 'walk').length;
  const signature = label.legs
    .map((l) =>
      l.kind === 'ride'
        ? `${l.routeId}:${l.board.id}>${l.alight.id}`
        : l.kind === 'tricycle'
          ? `trike:${l.fromZoneId}>${l.toZoneId}`
          : 'walk',
    )
    .join('|');
  return {
    id: hash(signature),
    legs: label.legs,
    totalMinutes: Math.round(label.minutes),
    totalFare: label.fare,
    regularFare: label.regular,
    transfers: Math.max(0, rides - 1),
    walkMeters: Math.round(label.walkM),
    sampleData: label.sample,
  };
}

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/** Itineraries that use the same vehicles in the same order are "the same trip". */
function tripKey(it: Itinerary): string {
  return it.legs
    .filter((l) => l.kind !== 'walk')
    .map((l) => (l.kind === 'ride' ? l.routeId : `trike`))
    .join('>') || 'walk';
}

export function compareItineraries(sort: SortBy) {
  return (a: Itinerary, b: Itinerary): number => {
    switch (sort) {
      case 'cheapest':
        return a.totalFare - b.totalFare || a.totalMinutes - b.totalMinutes;
      case 'fastest':
        return a.totalMinutes - b.totalMinutes || a.totalFare - b.totalFare;
      case 'fewest_transfers':
        return a.transfers - b.transfers || a.totalMinutes - b.totalMinutes || a.totalFare - b.totalFare;
    }
  };
}

/**
 * F1 route finder, fully offline. Round-based search (like RAPTOR): round k means
 * k transfers. Each stop keeps a small Pareto set of (minutes, fare) labels so that
 * both the cheapest and the fastest options survive.
 */
export function planTrips(pack: CityPack, from: Place, to: Place, opts: PlanOptions = {}): Itinerary[] {
  const sort = opts.sort ?? 'fastest';
  const discount = opts.discount ?? 'none';
  const maxTransfers = opts.maxTransfers ?? 2;
  const maxWalkM = opts.maxWalkM ?? 800;
  const maxTransferWalkM = opts.maxTransferWalkM ?? 400;
  const limit = opts.limit ?? 5;
  const idx = indexPack(pack, maxTransferWalkM);

  const results: Itinerary[] = [];

  // Direct options: walk only, or tricycle only.
  const directWalk = walkMeters(from, to);
  if (directWalk <= WALK_ONLY_MAX_M) results.push(toItinerary(extend(EMPTY, walkLeg(from, to, directWalk))));
  const directTrike = tricycleLeg(pack, from, to, discount);
  if (directTrike) results.push(toItinerary(extend(EMPTY, directTrike)));

  // Access: walk to nearby stops, or a tricycle to a stop if nothing is walkable.
  let boarding = new Map<string, Label[]>();
  for (const s of pack.stops) {
    const m = walkMeters(from, s);
    if (m <= maxWalkM) {
      const start = m < MIN_WALK_LEG_M ? EMPTY : extend(EMPTY, walkLeg(from, stopPlace(s), m));
      addPareto(boarding, s.id, start);
    }
  }
  // A tricycle to a nearby stop, and to the nearest bus terminals: intercity stops are kilometres
  // apart, so they are rarely walkable. Pareto pruning drops these when walking is as good.
  const walkable = new Set(boarding.keys());
  for (const s of nearestStops(pack, from, 4, localStops(pack))) {
    if (walkable.has(s.id)) continue;
    const leg = tricycleLeg(pack, from, stopPlace(s), discount);
    if (leg) addPareto(boarding, s.id, extend(EMPTY, leg));
  }
  for (const s of nearestStops(pack, from, 3, intercityStops(pack))) {
    if (walkable.has(s.id)) continue;
    const leg = tricycleLeg(pack, from, stopPlace(s), discount, true, TERMINAL_ACCESS_MAX_KM);
    if (leg) addPareto(boarding, s.id, extend(EMPTY, leg));
  }

  // Egress: from a stop, walk or take a tricycle to the destination.
  const egress = new Map<string, Leg>();
  for (const s of pack.stops) {
    const m = walkMeters(s, to);
    if (m <= maxWalkM) egress.set(s.id, walkLeg(stopPlace(s), to, m));
  }
  for (const s of nearestStops(pack, to, 6, localStops(pack))) {
    if (egress.has(s.id)) continue;
    const leg = tricycleLeg(pack, stopPlace(s), to, discount);
    if (leg) egress.set(s.id, leg);
  }
  for (const s of nearestStops(pack, to, 3, intercityStops(pack))) {
    if (egress.has(s.id)) continue;
    const leg = tricycleLeg(pack, stopPlace(s), to, discount, true, TERMINAL_ACCESS_MAX_KM);
    if (leg) egress.set(s.id, leg);
  }

  for (let round = 0; round <= maxTransfers; round++) {
    const arrivals = new Map<string, Label[]>();
    for (const [stopId, labels] of boarding) {
      for (const { pattern, idx: i } of idx.patternsByStop.get(stopId) ?? []) {
        const rule = idx.rulesById.get(pattern.route.fareRuleId);
        if (!rule) continue;
        for (const label of labels) {
          if (label.routeIds.includes(pattern.route.id)) continue;
          for (let j = i + 1; j < pattern.stops.length; j++) {
            const km = pattern.cumKm[j]! - pattern.cumKm[i]!;
            const leg: Leg = {
              kind: 'ride',
              mode: pattern.route.mode,
              routeId: pattern.route.id,
              signboard: pattern.route.signboard,
              headsign: pattern.headsign,
              direction: pattern.direction,
              board: pattern.stops[i]!,
              alight: pattern.stops[j]!,
              intermediateStops: pattern.stops.slice(i + 1, j),
              km: Math.round(km * 100) / 100,
              waitMinutes: pattern.route.headwayPeakMin / 2,
              rideMinutes: minutesFor(km, pattern.route.speedKmh ?? SPEED_KMH[pattern.route.mode]),
              ...rideFare(pack, pattern.route, rule, pattern.stops[i]!, pattern.stops[j]!, km, discount),
              verifiedAt: pattern.route.verifiedAt,
              ...(pattern.route.source ? { source: pattern.route.source } : {}),
              ...(pattern.route.operator ? { operator: pattern.route.operator } : {}),
            };
            const penalty = label.routeIds.length > 0 ? TRANSFER_PENALTY_MIN : 0;
            addPareto(arrivals, pattern.stops[j]!.id, extend(label, leg, penalty, pattern.route.id));
          }
        }
      }
    }

    for (const [stopId, labels] of arrivals) {
      const e = egress.get(stopId);
      if (!e) continue;
      for (const label of labels) {
        const finished = e.kind === 'walk' && e.meters < MIN_WALK_LEG_M ? label : extend(label, e);
        results.push(toItinerary(finished));
      }
    }

    if (round === maxTransfers) break;
    const next = new Map<string, Label[]>();
    for (const [stopId, labels] of arrivals) {
      for (const { stop, meters } of idx.neighbours.get(stopId) ?? []) {
        for (const label of labels) {
          const moved =
            meters < MIN_WALK_LEG_M
              ? label
              : extend(label, walkLeg(stopPlace(idx.stopsById.get(stopId)!), stopPlace(stop), meters));
          addPareto(next, stop.id, moved);
        }
      }
    }
    boarding = next;
  }

  // A long tricycle ride looks cheap by the per-km rule, but few drivers cross town for that fare.
  // Zone pairs the LGU itself lists are kept.
  const listedPair = directTrike && !directTrike.estimated && directTrike.fromZoneId !== directTrike.toZoneId;
  const hideLongTrike = directTrike && !listedPair && directTrike.km > TRICYCLE_HOP_KM && results.some((it) => hasRide(it) && tricycleKm(it) <= TRICYCLE_HOP_KM);

  // Keep the best variant of each distinct trip, then rank.
  const cmp = compareItineraries(sort);
  const bestByTrip = new Map<string, Itinerary>();
  for (const it of results) {
    if (hideLongTrike && it.legs.length === 1 && it.legs[0] === directTrike) continue;
    const key = tripKey(it);
    const cur = bestByTrip.get(key);
    if (!cur || cmp(it, cur) < 0) bestByTrip.set(key, it);
  }
  return dropDominated([...bestByTrip.values()]).sort(cmp).slice(0, limit);
}

const hasRide = (it: Itinerary) => it.legs.some((l) => l.kind === 'ride');
const tricycleKm = (it: Itinerary) => it.legs.reduce((s, l) => s + (l.kind === 'tricycle' ? l.km : 0), 0);

/** Minutes of slack: an option only 1–3 min faster than a cheaper, simpler one isn't worth showing. */
const DOMINANCE_SLACK_MIN = 3;

/**
 * Hick's law: fewer, meaningfully different choices. Drop an itinerary when another one
 * is no more expensive, has no more transfers, and is at most a few minutes slower.
 * A trip that needs a tricycle never hides one made only of jeepneys and buses: whether a
 * tricycle takes you is up to the driver.
 */
export function dropDominated(its: Itinerary[]): Itinerary[] {
  return its.filter(
    (it) =>
      !its.some(
        (o) =>
          o !== it &&
          !(tricycleKm(o) > 0 && tricycleKm(it) === 0 && hasRide(it)) &&
          o.totalFare <= it.totalFare &&
          o.transfers <= it.transfers &&
          o.totalMinutes <= it.totalMinutes + DOMINANCE_SLACK_MIN &&
          // A strict total order, so two near-equal options can never remove each other.
          lexLess(o, it),
      ),
  );
}

function lexLess(a: Itinerary, b: Itinerary): boolean {
  if (a.totalFare !== b.totalFare) return a.totalFare < b.totalFare;
  if (a.transfers !== b.transfers) return a.transfers < b.transfers;
  if (a.totalMinutes !== b.totalMinutes) return a.totalMinutes < b.totalMinutes;
  return a.id < b.id;
}

const intercityCache = new WeakMap<CityPack, Set<string>>();
const localCache = new WeakMap<CityPack, Set<string> | undefined>();

/**
 * Stops served by city routes. Highway pickup points of intercity buses are many and close
 * together; looking only at the nearest N stops overall would crowd out the city stops.
 */
function localStops(pack: CityPack): Set<string> | undefined {
  if (!localCache.has(pack)) {
    const set = new Set(pack.routes.filter((r) => !r.intercity).flatMap((r) => r.stopIds));
    localCache.set(pack, set.size ? set : undefined);
  }
  return localCache.get(pack);
}

/** Stops served by intercity buses and vans (cached per pack). */
function intercityStops(pack: CityPack): Set<string> {
  let set = intercityCache.get(pack);
  if (!set) {
    set = new Set(pack.routes.filter((r) => r.intercity).flatMap((r) => r.stopIds));
    intercityCache.set(pack, set);
  }
  return set;
}

export function nearestStops(pack: CityPack, point: { lat: number; lng: number }, n = 3, only?: Set<string>): Stop[] {
  if (only && only.size === 0) return [];
  return (only ? pack.stops.filter((s) => only.has(s.id)) : pack.stops)
    .map((s) => ({ s, d: haversineM(point, s) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((x) => x.s);
}
