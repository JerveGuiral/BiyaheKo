import { ROAD_FACTOR, type CityPack, type LatLng, type Route, type Stop } from '@biyaheko/router-lite';

const R = 6371000;

function toXY(origin: LatLng, p: LatLng): [number, number] {
  const x = ((p.lng - origin.lng) * Math.PI) / 180 * R * Math.cos((origin.lat * Math.PI) / 180);
  const y = ((p.lat - origin.lat) * Math.PI) / 180 * R;
  return [x, y];
}

export function routeStops(pack: CityPack, route: Route, direction: 'forward' | 'reverse' = 'forward'): Stop[] {
  const stops = route.stopIds.map((id) => pack.stops.find((s) => s.id === id)!).filter(Boolean);
  return direction === 'reverse' ? stops.reverse() : stops;
}

export interface Projection {
  /** Road kilometres from the first stop to the projected point. */
  alongKm: number;
  /** Metres from the point to the route line. */
  offsetM: number;
}

/** Project a point onto the polyline through the route's stops. */
export function projectOnRoute(stops: Stop[], p: LatLng): Projection {
  let best: Projection = { alongKm: 0, offsetM: Infinity };
  let cumM = 0;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!;
    const b = stops[i]!;
    const [bx, by] = toXY(a, b);
    const [px, py] = toXY(a, p);
    const segLen2 = bx * bx + by * by;
    const t = segLen2 === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / segLen2));
    const dx = px - t * bx;
    const dy = py - t * by;
    const offsetM = Math.sqrt(dx * dx + dy * dy);
    const segLen = Math.sqrt(segLen2);
    if (offsetM < best.offsetM) {
      best = { alongKm: ((cumM + t * segLen) * ROAD_FACTOR) / 1000, offsetM };
    }
    cumM += segLen;
  }
  return best;
}
