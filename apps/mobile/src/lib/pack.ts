import { intercity, packs } from '@biyaheko/data';
import { mergePacks, packForPoint, type CityPack, type CityPackMeta, type LatLng } from '@biyaheko/router-lite';

/**
 * Bundled city packs for all of Mindanao (F7). Search, routing and fares read from here, so the
 * core features work with no data connection at all. Pack updates are checked against the API.
 */
export const CITY_PACKS = packs as Record<string, CityPack>;
const INTERCITY = intercity as CityPack | undefined;

export const REGIONS = ['Davao Region', 'Northern Mindanao', 'SOCCSKSARGEN', 'Zamboanga Peninsula', 'Caraga', 'BARMM'] as const;

/** Cities sorted by region (in the order above), then by name. */
export const CITY_LIST: CityPackMeta[] = Object.values(CITY_PACKS)
  .map((p) => p.meta)
  .sort(
    (a, b) =>
      REGIONS.indexOf((a.region ?? '') as (typeof REGIONS)[number]) - REGIONS.indexOf((b.region ?? '') as (typeof REGIONS)[number]) ||
      a.cityName.localeCompare(b.cityName),
  );

export function getPack(cityId: string): CityPack {
  return CITY_PACKS[cityId] ?? CITY_PACKS.davao!;
}

let region: CityPack | undefined;

/**
 * Every city plus the intercity network in one pack, so a trip can cross city lines
 * (e.g. Davao → Tagum, Butuan → Surigao). Built once, on first use.
 */
export function getRegionPack(): CityPack {
  const cities = Object.values(CITY_PACKS);
  const base = INTERCITY?.meta ?? cities[0]!.meta;
  region ??= mergePacks(INTERCITY ? [...cities, INTERCITY] : cities, {
    cityId: 'mindanao',
    cityName: 'Mindanao',
    version: 1,
    generatedAt: base.generatedAt,
    sample: true,
    notice: base.notice,
    region: 'Mindanao',
    attribution: base.attribution,
  });
  return region;
}

/** Which city a point is in (or nearest to). */
export function detectCity(p: LatLng): { meta: CityPackMeta; inside: boolean; km: number } | null {
  const hit = packForPoint(Object.values(CITY_PACKS), p);
  return hit ? { meta: hit.pack.meta, inside: hit.inside, km: hit.km } : null;
}

export function cityCenter(cityId: string): LatLng {
  const m = getPack(cityId).meta;
  return m.center ?? { lat: 7.0731, lng: 125.6128 };
}

export function packSizeLabel(pack: CityPack): string {
  const bytes = JSON.stringify(pack).length;
  return bytes > 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.ceil(bytes / 1000)} KB`;
}
