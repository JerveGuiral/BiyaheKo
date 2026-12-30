import { describe, expect, it } from 'vitest';
import { intercity, packs } from '../../../data';
import { mergePacks, planTrips, validatePack, type CityPack, type RideLeg, type TricycleLeg } from './index';

/** Trips on the packs the app really ships, so a bad import or fare table fails here first. */
const all = packs as Record<string, CityPack>;
const region = mergePacks([...Object.values(all), intercity as CityPack], { ...(intercity as CityPack).meta, cityId: 'mindanao' });
const centre = (id: string) => ({ ...all[id]!.meta.center!, label: all[id]!.meta.cityName });
const plan = (a: string, b: string, discount: 'none' | 'senior' = 'none') => planTrips(region, centre(a), centre(b), { discount });
const rides = (a: string, b: string) => plan(a, b).flatMap((i) => i.legs).filter((l): l is RideLeg => l.kind === 'ride');

describe('shipped packs', () => {
  it('are valid and carry the evidence for every fare', () => {
    for (const p of [...Object.values(all), intercity as CityPack]) {
      expect(validatePack(p)).toEqual([]);
      for (const r of p.fareRules) {
        expect(r.evidence, r.id).toBeDefined();
        expect(r.sourceUrl, r.id).toMatch(/^https:/);
        expect(r.effectiveFrom >= '2026-09-28', r.id).toBe(true);
      }
    }
  });

  it.each([
    ['davao', 'general-santos', 38000],
    ['davao', 'cotabato', 63500],
    ['davao', 'cagayan-de-oro', 81500],
    ['davao', 'butuan', 83500],
    ['davao', 'mati', 47000],
    ['davao', 'tacurong', 43700],
  ])('finds a direct bus from %s to %s at the published fare, both ways', (a, b, fare) => {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const leg = rides(x, y).find((l) => l.mode === 'bus_aircon' && l.fare.regular === fare);
      expect(leg, `${x} → ${y}`).toBeDefined();
      expect(leg!.fare.evidence).toBe('reported');
    }
  });

  it('measures long routes along the road, not as the crow flies', () => {
    const r = (intercity as CityPack).routes.find((x) => x.id === 'rep-davao-tacurong')!;
    expect(r.stopKm!.at(-1)).toBeGreaterThan(155); // the operator says 162 km
    expect(r.stopKm!.at(-1)).toBeLessThan(170);
  });

  it('uses the Davao City tricycle fare, and only inside Davao', () => {
    const c = centre('davao');
    const trike = planTrips(region, c, { lat: c.lat + 0.02, lng: c.lng, label: 'B' }, { limit: 10 })
      .flatMap((i) => i.legs)
      .find((l): l is TricycleLeg => l.kind === 'tricycle');
    expect(trike?.fare).toMatchObject({ amount: 1000, evidence: 'official', sample: false });
    const k = centre('kidapawan');
    const other = planTrips(region, k, { lat: k.lat + 0.02, lng: k.lng, label: 'B' }, { limit: 10 })
      .flatMap((i) => i.legs)
      .find((l): l is TricycleLeg => l.kind === 'tricycle');
    expect(other?.estimated).toBe(true);
  });

  it('never lets a tricycle hide a jeepney or bus across Davao', () => {
    const lanang = { lat: 7.0989, lng: 125.6316, label: 'SM Lanang Premier' };
    const ateneo = { lat: 7.0722, lng: 125.6131, label: 'Ateneo de Davao University' };
    for (const sort of ['fastest', 'cheapest', 'fewest_transfers'] as const) {
      const trips = planTrips(region, lanang, ateneo, { sort });
      expect(trips.some((i) => i.legs.some((l) => l.kind === 'ride') && i.legs.every((l) => l.kind !== 'tricycle')), sort).toBe(true);
      expect(trips.some((i) => i.legs.length === 1 && i.legs[0]!.kind === 'tricycle'), sort).toBe(false);
    }
  });

  it('still offers a tricycle for a short hop', () => {
    const from = { lat: 7.0989, lng: 125.6316, label: 'A' };
    const to = { lat: 7.1109, lng: 125.6316, label: 'B' };
    expect(planTrips(region, from, to).some((i) => i.legs.some((l) => l.kind === 'tricycle'))).toBe(true);
  });
});
