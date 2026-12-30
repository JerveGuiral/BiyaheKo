import { describe, expect, it } from 'vitest';
import {
  baryaPrep,
  computeDistanceFare,
  findPublishedFare,
  formatBarya,
  formatPeso,
  overchargeAmount,
  publishedFareQuote,
  roundCentavos,
  tricycleDistanceFare,
  tricycleFare,
  tricycleRuleCovers,
  zoneForPoint,
  type FareRule,
  type PublishedFare,
  type TricycleMatrix,
} from './index';

const jeep: FareRule = {
  id: 'jeep',
  mode: 'jeep',
  baseFare: 1300,
  baseKm: 4,
  perKm: 180,
  discountPct: 20,
  rounding: 'nearest_25c',
  legalBasis: 'TEST rule',
  effectiveFrom: '2023-10-08',
};

const matrix: TricycleMatrix = {
  lguId: 'lgu-test',
  lguName: 'Test City',
  ordinanceNo: 'Ord. TEST',
  effectiveFrom: '2025-01-01',
  discountPct: 20,
  rounding: 'nearest_25c',
  minimumFare: 1500,
  zones: [
    { id: 'A', name: 'Poblacion', lat: 7.0, lng: 125.0, radiusM: 800 },
    { id: 'B', name: 'San Jose', lat: 7.02, lng: 125.0, radiusM: 800 },
  ],
  fares: [{ fromZone: 'A', toZone: 'B', regularFare: 4000, specialTripFare: 8000 }],
};

describe('roundCentavos', () => {
  it('rounds to quarter pesos', () => {
    expect(roundCentavos(1480, 'nearest_25c')).toBe(1475);
    expect(roundCentavos(1490, 'nearest_25c')).toBe(1500);
    expect(roundCentavos(1401, 'up_25c')).toBe(1425);
    expect(roundCentavos(1400, 'up_25c')).toBe(1400);
    expect(roundCentavos(1440, 'up_peso')).toBe(1500);
  });
});

describe('computeDistanceFare', () => {
  it('charges the base fare within the base distance', () => {
    expect(computeDistanceFare(jeep, 0).amount).toBe(1300);
    expect(computeDistanceFare(jeep, 4).amount).toBe(1300);
    expect(computeDistanceFare(jeep, 4.000001).amount).toBe(1300);
  });

  it('counts a started kilometre as a full kilometre', () => {
    const q = computeDistanceFare(jeep, 4.2);
    expect(q.breakdown.extraKm).toBe(1);
    expect(q.regular).toBe(1475); // 13 + 1.80 = 14.80 → 14.75
  });

  it('applies the 20% discount and rounds', () => {
    const q = computeDistanceFare(jeep, 3, 'student');
    expect(q.regular).toBe(1300);
    expect(q.amount).toBe(1050); // 10.40 → 10.50
    expect(q.discountApplied).toBe(true);
  });

  it('rejects negative distances', () => {
    expect(() => computeDistanceFare(jeep, -1)).toThrow(RangeError);
  });

  it('cites the legal basis', () => {
    expect(computeDistanceFare(jeep, 1).source).toContain('TEST rule');
  });
});

describe('tricycleFare', () => {
  it('looks up rows in both directions', () => {
    expect(tricycleFare(matrix, 'A', 'B')?.amount).toBe(4000);
    expect(tricycleFare(matrix, 'B', 'A')?.amount).toBe(4000);
  });

  it('uses the minimum fare within one zone', () => {
    expect(tricycleFare(matrix, 'A', 'A')?.amount).toBe(1500);
  });

  it('discounts regular trips but not special trips', () => {
    expect(tricycleFare(matrix, 'A', 'B', 'senior')?.amount).toBe(3200);
    expect(tricycleFare(matrix, 'A', 'B', 'senior', { specialTrip: true })?.amount).toBe(8000);
  });

  it('returns undefined for unknown pairs', () => {
    expect(tricycleFare(matrix, 'A', 'Z')).toBeUndefined();
  });

  it('finds the zone for a point', () => {
    expect(zoneForPoint(matrix, 7.001, 125.0)?.id).toBe('A');
    expect(zoneForPoint(matrix, 7.5, 125.0)).toBeUndefined();
  });

  it('computes the overcharge', () => {
    expect(overchargeAmount(8000, 4000)).toBe(4000);
    expect(overchargeAmount(3000, 4000)).toBe(0);
  });
});

describe('fares in force since 28 September 2026', () => {
  const rule = (o: Partial<FareRule>): FareRule => ({ ...jeep, effectiveFrom: '2026-09-28', evidence: 'reported', ...o });

  it('gives the published discounted minimums for jeepneys', () => {
    expect(computeDistanceFare(rule({ baseFare: 1400, perKm: 200 }), 3, 'student').amount).toBe(1125);
    expect(computeDistanceFare(rule({ baseFare: 1700, perKm: 240 }), 3, 'senior').amount).toBe(1350);
  });

  it('matches the published Davao – Tacurong fares (162 km)', () => {
    const ordinary = rule({ mode: 'bus', baseFare: 1200, baseKm: 5, perKm: 220, rounding: 'nearest_peso' });
    const aircon = rule({ mode: 'bus_aircon', baseFare: 1350, baseKm: 5, perKm: 270, rounding: 'nearest_peso' });
    expect(computeDistanceFare(ordinary, 162).amount).toBe(35700);
    expect(computeDistanceFare(ordinary, 162, 'pwd').amount).toBe(28600);
    expect(computeDistanceFare(aircon, 162).amount).toBe(43700);
    expect(computeDistanceFare(aircon, 162, 'pwd').amount).toBe(35000);
  });

  it('carries the evidence into the quote', () => {
    const q = computeDistanceFare(rule({ sourceUrl: 'https://example.test', checkedAt: '2026-12-28' }), 3);
    expect(q).toMatchObject({ evidence: 'reported', sourceUrl: 'https://example.test', checkedAt: '2026-12-28' });
    expect(computeDistanceFare(jeep, 3)).not.toHaveProperty('evidence');
  });
});

describe('tricycleDistanceFare', () => {
  const davao: TricycleMatrix = {
    ...matrix,
    zones: [],
    fares: [],
    minimumFare: 1000,
    distanceRule: { baseFare: 1000, baseKm: 4, perKm: 100, discountedBaseFare: 800, discountedPerKm: 80 },
    center: { lat: 7.07, lng: 125.61 },
    radiusKm: 20,
    evidence: 'official',
  };

  it('uses the printed regular and discounted rates', () => {
    expect(tricycleDistanceFare(davao, 4)?.amount).toBe(1000);
    expect(tricycleDistanceFare(davao, 5.2)?.amount).toBe(1200);
    expect(tricycleDistanceFare(davao, 3, 'senior')).toMatchObject({ amount: 800, regular: 1000, discountApplied: true, evidence: 'official' });
    expect(tricycleDistanceFare(davao, 5.2, 'student')?.amount).toBe(950); // 9.60 → 9.50
  });

  it('falls back to the percentage discount', () => {
    const gensan = { ...davao, distanceRule: { baseFare: 1500, baseKm: 4, perKm: 100 } };
    expect(tricycleDistanceFare(gensan, 2, 'pwd')?.amount).toBe(1200);
  });

  it('only covers its own area, and only when there is a rule', () => {
    expect(tricycleRuleCovers(davao, 7.1, 125.6)).toBe(true);
    expect(tricycleRuleCovers(davao, 6.11, 125.17)).toBe(false);
    expect(tricycleRuleCovers(matrix, 7.0, 125.0)).toBe(false);
    expect(tricycleDistanceFare(matrix, 2)).toBeUndefined();
  });
});

describe('published fares', () => {
  const fares: PublishedFare[] = [
    { from: 'Davao City', to: 'Tacurong', mode: 'bus_aircon', regular: 43700, discounted: 35000, operator: 'Yellow Bus Line', effectiveFrom: '2026-11-17', evidence: 'reported' },
    { from: 'Davao City', to: 'Digos', mode: 'bus_aircon', regular: 14500, effectiveFrom: '2026-09-28', evidence: 'reported' },
  ];

  it('finds a pair in both directions, for the right class only', () => {
    expect(findPublishedFare(fares, 'Tacurong', 'Davao City', 'bus_aircon')?.regular).toBe(43700);
    expect(findPublishedFare(fares, 'Davao City', 'Tacurong', 'bus')).toBeUndefined();
    expect(findPublishedFare(fares, 'Davao City', undefined, 'bus_aircon')).toBeUndefined();
  });

  it('quotes the published discount, or 20% off in whole pesos', () => {
    expect(publishedFareQuote(fares[0]!, 'senior')).toMatchObject({ amount: 35000, regular: 43700, discountApplied: true, sample: true });
    expect(publishedFareQuote(fares[1]!, 'senior').amount).toBe(11600);
    expect(publishedFareQuote(fares[1]!).source).toContain('2026-09-28');
  });
});

describe('baryaPrep', () => {
  it('suggests the fewest pieces', () => {
    expect(formatBarya(baryaPrep(1300))).toBe('1×₱10 + 3×₱1');
    expect(formatBarya(baryaPrep(3300))).toBe('1×₱20 + 1×₱10 + 3×₱1');
    expect(formatBarya(baryaPrep(1475))).toBe('1×₱10 + 4×₱1 + 3×₱0.25');
  });

  it('rounds odd centavos up to the next 25 centavos', () => {
    const sum = baryaPrep(1410).reduce((s, i) => s + i.denomination * i.count, 0);
    expect(sum).toBe(1425);
  });

  it('returns nothing for a free ride', () => {
    expect(baryaPrep(0)).toEqual([]);
  });
});

describe('formatPeso', () => {
  it('formats pesos', () => {
    expect(formatPeso(1300)).toBe('₱13');
    expect(formatPeso(1450)).toBe('₱14.50');
    expect(formatPeso(125000)).toBe('₱1,250');
    expect(formatPeso(25)).toBe('₱0.25');
  });
});
