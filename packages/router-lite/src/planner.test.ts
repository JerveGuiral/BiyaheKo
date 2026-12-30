import { describe, expect, it } from 'vitest';
import packJson from '../../../data/cities/davao/sample.json';
import {
  gpsIntervalMs,
  legProgress,
  planTrips,
  searchPlaces,
  stepText,
  validatePack,
  type CityPack,
  type Itinerary,
  type Place,
  type RideLeg,
} from './index';

const pack = packJson as unknown as CityPack;

const place = (id: string): Place => {
  const lm = pack.landmarks.find((l) => l.id === id);
  if (!lm) throw new Error(`no landmark ${id}`);
  return { lat: lm.lat, lng: lm.lng, label: lm.name };
};

const rides = (it: Itinerary) => it.legs.filter((l): l is RideLeg => l.kind === 'ride');

describe('sample pack', () => {
  it('is structurally valid', () => {
    expect(validatePack(pack)).toEqual([]);
  });
});

describe('planTrips', () => {
  const toril = place('lm-toril-market');
  const ateneo = place('lm-addu');

  it('finds routes from Toril to Ateneo', () => {
    const its = planTrips(pack, toril, ateneo, { sort: 'fastest' });
    expect(its.length).toBeGreaterThan(1);
    for (const it of its) {
      expect(it.totalFare).toBeGreaterThan(0);
      expect(it.transfers).toBeLessThanOrEqual(2);
      expect(it.sampleData).toBe(true);
    }
  });

  it('includes the direct bus and a jeep-only option', () => {
    const its = planTrips(pack, toril, ateneo, { limit: 10 });
    const signatures = its.map((it) => rides(it).map((r) => r.routeId).join('>'));
    expect(signatures).toContain('toril-panacan-bus');
    expect(signatures.some((s) => s.startsWith('toril-bankerohan>'))).toBe(true);
  });

  it('honours the sort order', () => {
    const cheap = planTrips(pack, toril, ateneo, { sort: 'cheapest' });
    for (let i = 1; i < cheap.length; i++) expect(cheap[i]!.totalFare).toBeGreaterThanOrEqual(cheap[i - 1]!.totalFare);
    const fast = planTrips(pack, toril, ateneo, { sort: 'fastest' });
    for (let i = 1; i < fast.length; i++) expect(fast[i]!.totalMinutes).toBeGreaterThanOrEqual(fast[i - 1]!.totalMinutes);
    const few = planTrips(pack, toril, ateneo, { sort: 'fewest_transfers' });
    expect(few[0]!.transfers).toBe(0);
  });

  it('applies the student discount to every fare', () => {
    const regular = planTrips(pack, toril, ateneo, { sort: 'cheapest' })[0]!;
    const student = planTrips(pack, toril, ateneo, { sort: 'cheapest', discount: 'student' })[0]!;
    expect(student.totalFare).toBeLessThan(regular.totalFare);
    expect(student.regularFare).toBe(student.legs.reduce((s, l) => s + ('fare' in l ? l.fare.regular : 0), 0));
  });

  it('rides in the correct direction', () => {
    const it = planTrips(pack, toril, ateneo, { sort: 'fewest_transfers' })[0]!;
    const r = rides(it)[0]!;
    expect(r.board.id).toBe('toril-market');
    expect(r.headsign).toBe('Panacan');
  });

  it('uses a tricycle for the last mile to the airport', () => {
    const its = planTrips(pack, place('lm-abreeza'), place('lm-airport'), { limit: 10 });
    expect(its.length).toBeGreaterThan(0);
    expect(its.some((it) => it.legs.some((l) => l.kind === 'tricycle'))).toBe(true);
  });

  it('suggests walking for very short trips', () => {
    const its = planTrips(pack, place('lm-addu'), place('lm-roxas-night-market'));
    expect(its[0]!.legs).toHaveLength(1);
    expect(its[0]!.legs[0]!.kind).toBe('walk');
    expect(its[0]!.totalFare).toBe(0);
  });

  it('hides options that are slower, pricier and have more transfers than another', () => {
    const its = planTrips(pack, toril, ateneo, { limit: 10 });
    for (const a of its) {
      for (const b of its) {
        if (a === b) continue;
        const dominated =
          b.totalFare <= a.totalFare && b.transfers <= a.transfers && b.totalMinutes <= a.totalMinutes;
        const identical =
          b.totalFare === a.totalFare && b.transfers === a.transfers && b.totalMinutes === a.totalMinutes;
        expect(dominated && !identical).toBe(false);
      }
    }
  });

  it('returns nothing when the destination is unreachable', () => {
    const manila: Place = { lat: 14.5995, lng: 120.9842, label: 'Manila' };
    expect(planTrips(pack, toril, manila)).toEqual([]);
  });

  it('is fast enough for a budget phone', () => {
    const t0 = Date.now();
    for (let i = 0; i < 20; i++) planTrips(pack, toril, place('lm-panacan'), { maxTransfers: 2 });
    expect((Date.now() - t0) / 20).toBeLessThan(200);
  });
});

describe('searchPlaces', () => {
  it('finds landmarks by alias', () => {
    expect(searchPlaces(pack, 'sm ecoland')[0]?.id).toBe('lm-sm-ecoland');
    expect(searchPlaces(pack, 'ADDU')[0]?.id).toBe('lm-addu');
  });

  it('matches word prefixes and ignores case and accents', () => {
    expect(searchPlaces(pack, 'gais baj')[0]?.id).toBe('lm-gaisano-mall');
    expect(searchPlaces(pack, 'MÁTINA town')[0]?.id).toBe('lm-mts');
  });

  it('needs at least two characters', () => {
    expect(searchPlaces(pack, 's')).toEqual([]);
  });
});

describe('stepText', () => {
  it('writes landmark-first directions in three languages', () => {
    const it = planTrips(pack, place('lm-toril-market'), place('lm-addu'), { sort: 'fewest_transfers' })[0]!;
    const ride = rides(it)[0]!;
    expect(stepText(ride, 'tl').title).toContain('sa harap ng Toril Public Market');
    expect(stepText(ride, 'tl').detail).toContain('Para po sa');
    expect(stepText(ride, 'ceb').detail).toContain('Lugar lang sa');
    expect(stepText(ride, 'en').title).toContain('Toril – Panacan');
  });
});

describe('legProgress', () => {
  it('alerts near the alighting stop and counts stops left', () => {
    const it = planTrips(pack, place('lm-toril-market'), place('lm-addu'), { sort: 'fewest_transfers' })[0]!;
    const ride = rides(it)[0]!;
    const far = legProgress(ride, ride.board);
    expect(far.alert).toBe(false);
    expect(far.stopsRemaining).toBe(ride.intermediateStops.length + 1);
    const near = legProgress(ride, { lat: ride.alight.lat + 0.001, lng: ride.alight.lng });
    expect(near.alert).toBe(true);
    expect(near.stopsRemaining).toBe(0);
  });

  it('samples GPS less often when far away', () => {
    expect(gpsIntervalMs(5000)).toBe(30_000);
    expect(gpsIntervalMs(500)).toBe(5_000);
  });
});
