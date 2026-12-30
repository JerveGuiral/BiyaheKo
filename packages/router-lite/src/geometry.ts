import { haversineM } from './geo';
import type { CityPack, LatLng, Leg, Route } from './types';

/** Local flat projection (metres) around a reference latitude: accurate enough within a city. */
function project(p: LatLng, lat0: number): { x: number; y: number } {
  const k = 111_320;
  return { x: p.lng * k * Math.cos((lat0 * Math.PI) / 180), y: p.lat * 110_540 };
}

/** Distance in metres from `p` to segment a–b, and how far along the segment (0–1) the closest point is. */
export function pointToSegment(p: LatLng, a: LatLng, b: LatLng): { meters: number; t: number } {
  const P = project(p, p.lat);
  const A = project(a, p.lat);
  const B = project(b, p.lat);
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((P.x - A.x) * dx + (P.y - A.y) * dy) / len2));
  const cx = A.x + t * dx - P.x;
  const cy = A.y + t * dy - P.y;
  return { meters: Math.sqrt(cx * cx + cy * cy), t };
}

/** Shortest distance from a point to a polyline, in metres. Used for "you left the route". */
export function distanceToPathM(p: LatLng, path: LatLng[]): number {
  if (path.length === 0) return Infinity;
  if (path.length === 1) return haversineM(p, path[0]!);
  let best = Infinity;
  for (let i = 1; i < path.length; i++) best = Math.min(best, pointToSegment(p, path[i - 1]!, path[i]!).meters);
  return best;
}

export function pathLengthM(path: LatLng[]): number {
  let m = 0;
  for (let i = 1; i < path.length; i++) m += haversineM(path[i - 1]!, path[i]!);
  return m;
}

/** Douglas–Peucker simplification with a tolerance in metres. */
export function simplifyPath<T extends LatLng>(path: T[], toleranceM: number): T[] {
  if (path.length <= 2) return path;
  const keep = new Uint8Array(path.length);
  keep[0] = 1;
  keep[path.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, path.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let worst = -1;
    let worstD = 0;
    for (let i = s + 1; i < e; i++) {
      const d = pointToSegment(path[i]!, path[s]!, path[e]!).meters;
      if (d > worstD) {
        worstD = d;
        worst = i;
      }
    }
    if (worst > 0 && worstD > toleranceM) {
      keep[worst] = 1;
      stack.push([s, worst], [worst, e]);
    }
  }
  return path.filter((_, i) => keep[i]);
}

const toLatLng = ([lat, lng]: [number, number]): LatLng => ({ lat, lng });

/** Index of the shape vertex nearest to `p`, searching from `from` onwards. */
function nearestIndex(shape: LatLng[], p: LatLng, from = 0): number {
  let best = from;
  let bestD = Infinity;
  for (let i = from; i < shape.length; i++) {
    const d = haversineM(shape[i]!, p);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** The part of a route's road geometry between two points, in travel order. */
export function sliceShape(route: Route, from: LatLng, to: LatLng, direction: 'forward' | 'reverse'): LatLng[] | null {
  if (!route.shape || route.shape.length < 2) return null;
  const shape = route.shape.map(toLatLng);
  if (direction === 'reverse') shape.reverse();
  const a = nearestIndex(shape, from);
  const b = nearestIndex(shape, to, a);
  // The boarding point must be on (near) the line, or the slice is meaningless.
  if (haversineM(shape[a]!, from) > 400 || haversineM(shape[b]!, to) > 400) return null;
  return [from, ...shape.slice(a, b + 1), to];
}

const routeIndex = new WeakMap<CityPack, Map<string, Route>>();
function routeById(pack: CityPack, id: string): Route | undefined {
  let m = routeIndex.get(pack);
  if (!m) {
    m = new Map(pack.routes.map((r) => [r.id, r]));
    routeIndex.set(pack, m);
  }
  return m.get(id);
}

/**
 * The line to draw for one leg. Rides follow the road geometry when the pack has it, and
 * otherwise connect the stops in order. Walks and tricycle rides are straight lines (no
 * street network on the device yet).
 */
export function legPath(pack: CityPack, leg: Leg): LatLng[] {
  if (leg.kind !== 'ride') return [leg.from, leg.to];
  const route = routeById(pack, leg.routeId);
  const sliced = route ? sliceShape(route, leg.board, leg.alight, leg.direction) : null;
  return sliced ?? [leg.board, ...leg.intermediateStops, leg.alight];
}

export interface Bounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export function boundsOf(points: LatLng[]): Bounds | null {
  if (!points.length) return null;
  const b = { minLat: Infinity, maxLat: -Infinity, minLng: Infinity, maxLng: -Infinity };
  for (const p of points) {
    b.minLat = Math.min(b.minLat, p.lat);
    b.maxLat = Math.max(b.maxLat, p.lat);
    b.minLng = Math.min(b.minLng, p.lng);
    b.maxLng = Math.max(b.maxLng, p.lng);
  }
  return b;
}

/** Compass bearing from a to b, degrees clockwise from north. */
export function bearingDeg(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return ((Math.atan2(y, x) / r) + 360) % 360;
}
