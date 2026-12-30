import type { TricycleMatrix } from '@biyaheko/fare-engine';
import { haversineM } from './geo';
import { hasTricycleFares } from './planner';
import type { CityPack, CityPackMeta, LatLng } from './types';

/**
 * Combine city packs (and the intercity network) into one region pack, so a trip can start in
 * one city and end in another. Ids are globally unique by construction (the importer namespaces
 * OpenStreetMap ids), so duplicates are the same object and the first copy wins.
 */
export function mergePacks(packs: CityPack[], meta: CityPackMeta): CityPack {
  const uniq = <T extends { id: string }>(lists: T[][]): T[] => {
    const seen = new Map<string, T>();
    for (const list of lists) for (const x of list) if (!seen.has(x.id)) seen.set(x.id, x);
    return [...seen.values()];
  };
  const tricycles: TricycleMatrix[] = [];
  for (const p of packs) for (const m of p.tricycles ?? [p.tricycle]) if (hasTricycleFares(m) && !tricycles.some((t) => t.lguId === m.lguId)) tricycles.push(m);
  return {
    meta: { ...meta, kind: 'region' },
    stops: uniq(packs.map((p) => p.stops)),
    routes: uniq(packs.map((p) => p.routes)),
    landmarks: uniq(packs.map((p) => p.landmarks)),
    fareRules: uniq(packs.map((p) => p.fareRules)),
    tricycle: tricycles[0] ?? emptyTricycleMatrix(meta.cityId, meta.cityName),
    tricycles,
    publishedFares: packs.flatMap((p) => p.publishedFares ?? []),
  };
}

export function emptyTricycleMatrix(lguId: string, lguName: string): TricycleMatrix {
  return {
    lguId,
    lguName,
    ordinanceNo: 'Not yet encoded',
    effectiveFrom: '',
    discountPct: 20,
    rounding: 'nearest_25c',
    minimumFare: 0,
    zones: [],
    fares: [],
  };
}

/** The pack whose service area contains (or is closest to) a point: "which city am I in?". */
export function packForPoint(packs: CityPack[], p: LatLng): { pack: CityPack; inside: boolean; km: number } | null {
  let best: { pack: CityPack; inside: boolean; km: number } | null = null;
  for (const pack of packs) {
    const c = pack.meta.center;
    if (!c || pack.meta.kind === 'intercity') continue;
    const km = haversineM(p, c) / 1000;
    const inside = km <= (pack.meta.radiusKm ?? 10);
    if (!best || (inside && !best.inside) || (inside === best.inside && km < best.km)) best = { pack, inside, km };
  }
  return best;
}
