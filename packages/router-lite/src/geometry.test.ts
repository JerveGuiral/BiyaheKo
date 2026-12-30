import { describe, expect, it } from 'vitest';
import packJson from '../../../data/cities/davao/sample.json';
import {
  bearingDeg,
  distanceToPathM,
  emptyTricycleMatrix,
  legPath,
  mergePacks,
  packForPoint,
  pathLengthM,
  planTrips,
  simplifyPath,
  sliceShape,
  type CityPack,
  type Route,
  type TricycleLeg,
} from './index';

const pack = packJson as unknown as CityPack;

// A straight east-west line along the equator: 0.01° of longitude ≈ 1.11 km.
const line = [
  { lat: 0, lng: 0 },
  { lat: 0, lng: 0.01 },
  { lat: 0, lng: 0.02 },
];

describe('geometry', () => {
  it('measures distance to a path', () => {
    expect(distanceToPathM({ lat: 0, lng: 0.015 }, line)).toBeLessThan(1);
    // 0.001° of latitude ≈ 111 m off the line.
    expect(distanceToPathM({ lat: 0.001, lng: 0.015 }, line)).toBeGreaterThan(100);
    expect(distanceToPathM({ lat: 0.001, lng: 0.015 }, line)).toBeLessThan(120);
  });

  it('measures path length', () => {
    expect(pathLengthM(line)).toBeGreaterThan(2200);
    expect(pathLengthM(line)).toBeLessThan(2250);
  });

  it('drops points that add no shape', () => {
    const noisy = [...line.slice(0, 2), { lat: 0.00001, lng: 0.015 }, line[2]!];
    expect(simplifyPath(noisy, 10)).toHaveLength(2);
  });

  it('gives compass bearings', () => {
    expect(Math.round(bearingDeg({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }))).toBe(90);
    expect(Math.round(bearingDeg({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }))).toBe(0);
  });

  it('cuts a route shape between board and alight points, both directions', () => {
    const route = { shape: line.map((p) => [p.lat, p.lng]) } as unknown as Route;
    const fwd = sliceShape(route, { lat: 0, lng: 0.002 }, { lat: 0, lng: 0.018 }, 'forward')!;
    expect(fwd[0]!.lng).toBeCloseTo(0.002, 4);
    expect(fwd[fwd.length - 1]!.lng).toBeCloseTo(0.018, 4);
    const rev = sliceShape(route, { lat: 0, lng: 0.018 }, { lat: 0, lng: 0.002 }, 'reverse')!;
    expect(rev[0]!.lng).toBeGreaterThan(rev[rev.length - 1]!.lng);
    // Too far from the shape: no slice, the caller falls back to stop-to-stop lines.
    expect(sliceShape(route, { lat: 0.01, lng: 0.002 }, { lat: 0, lng: 0.018 }, 'forward')).toBeNull();
  });

  it('draws every leg of a planned trip', () => {
    const lm = (id: string) => {
      const l = pack.landmarks.find((x) => x.id === id)!;
      return { lat: l.lat, lng: l.lng, label: l.name };
    };
    const [it0] = planTrips(pack, lm(pack.landmarks[0]!.id), lm(pack.landmarks[pack.landmarks.length - 1]!.id));
    expect(it0).toBeDefined();
    for (const leg of it0!.legs) expect(legPath(pack, leg).length).toBeGreaterThanOrEqual(2);
  });
});

describe('region merge', () => {
  const other: CityPack = {
    meta: { cityId: 'elsewhere', cityName: 'Elsewhere', version: 1, generatedAt: '2026-01-01', sample: true, notice: '', center: { lat: 8.48, lng: 124.65 }, radiusKm: 12 },
    stops: [],
    routes: [],
    landmarks: [{ ...pack.landmarks[0]!, id: 'elsewhere-lm', lat: 8.48, lng: 124.65 }],
    fareRules: pack.fareRules,
    tricycle: emptyTricycleMatrix('elsewhere', 'Elsewhere'),
  };
  const davao: CityPack = { ...pack, meta: { ...pack.meta, center: { lat: 7.07, lng: 125.61 }, radiusKm: 20 } };

  it('keeps everything once and only real tricycle matrices', () => {
    const merged = mergePacks([davao, other, davao], { cityId: 'mindanao', cityName: 'Mindanao', version: 1, generatedAt: '', sample: true, notice: '' });
    expect(merged.landmarks).toHaveLength(pack.landmarks.length + 1);
    expect(merged.stops).toHaveLength(pack.stops.length);
    expect(merged.tricycles).toHaveLength(1);
    expect(merged.meta.kind).toBe('region');
  });

  it('finds the city a point is in', () => {
    expect(packForPoint([davao, other], { lat: 8.481, lng: 124.651 })).toMatchObject({ inside: true, pack: { meta: { cityId: 'elsewhere' } } });
    expect(packForPoint([davao, other], { lat: 7.08, lng: 125.6 })?.pack.meta.cityId).toBe(pack.meta.cityId);
    expect(packForPoint([davao, other], { lat: 9.8, lng: 126.1 })?.inside).toBe(false);
  });
});

describe('tricycle estimate', () => {
  it('estimates a fare where no ordinance is encoded, and says so', () => {
    const bare: CityPack = { ...pack, routes: [], stops: [], tricycle: emptyTricycleMatrix('x', 'X') };
    const a = pack.landmarks[0]!;
    const from = { lat: a.lat, lng: a.lng, label: 'A' };
    const to = { lat: a.lat + 0.018, lng: a.lng, label: 'B' }; // ≈ 2 km north
    const legs = planTrips(bare, from, to).flatMap((i) => i.legs);
    const trike = legs.find((l): l is TricycleLeg => l.kind === 'tricycle');
    expect(trike).toBeDefined();
    expect(trike!.estimated).toBe(true);
    expect(trike!.fare.amount).toBe(1500);
    expect(trike!.fare.evidence).toBe('estimate');
    expect(trike!.fare.source.toLowerCase()).toContain('estimate');
  });
});
