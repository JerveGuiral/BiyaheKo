import { haversineM } from './geo';
import type { CityPack, LatLng } from './types';

export interface PlaceResult extends LatLng {
  id: string;
  label: string;
  sublabel: string;
  kind: 'landmark' | 'stop';
  score: number;
}

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalised names are cached per pack: a region has thousands of places and we search per keystroke. */
const normCache = new Map<string, string>();
function norm(s: string): string {
  let n = normCache.get(s);
  if (n === undefined) {
    n = normalize(s);
    if (normCache.size > 50_000) normCache.clear();
    normCache.set(s, n);
  }
  return n;
}

function scoreName(name: string, q: string, qTokens: string[]): number {
  const n = norm(name);
  if (!n) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 85;
  const words = n.split(' ');
  if (qTokens.every((t) => words.some((w) => w.startsWith(t)))) return 70;
  if (n.includes(q)) return 50;
  const hits = qTokens.filter((t) => words.some((w) => w.startsWith(t))).length;
  return hits > 0 ? 20 * (hits / qTokens.length) : 0;
}

/**
 * Landmark-aware place search (offline). Landmarks outrank stops with the same
 * score because people search "SM Lanang", not stop names. With `near`, ties are
 * broken by distance.
 */
export function searchPlaces(
  pack: CityPack,
  query: string,
  opts: { limit?: number; near?: LatLng } = {},
): PlaceResult[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  const qTokens = q.split(' ');
  const out: PlaceResult[] = [];

  for (const l of pack.landmarks) {
    const score = Math.max(scoreName(l.name, q, qTokens), ...(l.aliases ?? []).map((a) => scoreName(a, q, qTokens)));
    if (score > 0) {
      out.push({ id: l.id, label: l.name, sublabel: l.area ? `${l.category} · ${l.area}` : l.category, kind: 'landmark', lat: l.lat, lng: l.lng, score: score + 5 });
    }
  }
  for (const s of pack.stops) {
    const score = Math.max(scoreName(s.name, q, qTokens), scoreName(s.landmark, q, qTokens) - 10);
    if (score > 0) {
      out.push({ id: s.id, label: s.name, sublabel: s.area ? `${s.landmark} · ${s.area}` : s.landmark, kind: 'stop', lat: s.lat, lng: s.lng, score });
    }
  }

  const near = opts.near;
  if (near) {
    // Across a whole region, a place 300 km away is rarely meant: fade the score with distance.
    for (const r of out) r.score -= Math.min(30, haversineM(near, r) / 10_000);
  }
  out.sort((a, b) => b.score - a.score || (near ? haversineM(near, a) - haversineM(near, b) : 0));
  // Drop near-duplicates (a landmark and the stop named after it).
  const seen = new Set<string>();
  const unique = out.filter((r) => {
    const key = normalize(r.label);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.slice(0, opts.limit ?? 8);
}
