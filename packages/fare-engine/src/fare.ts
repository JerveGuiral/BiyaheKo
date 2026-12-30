import type {
  Centavos,
  DiscountType,
  FareProvenance,
  FareQuote,
  FareRule,
  PublishedFare,
  RoundingRule,
  TricycleMatrix,
  TricycleZone,
} from './types';

export function roundCentavos(value: number, rule: RoundingRule): Centavos {
  switch (rule) {
    case 'nearest_25c':
      return Math.round(value / 25) * 25;
    case 'up_25c':
      return Math.ceil(value / 25 - 1e-9) * 25;
    case 'nearest_peso':
      return Math.round(value / 100) * 100;
    case 'up_peso':
      return Math.ceil(value / 100 - 1e-9) * 100;
    case 'none':
      return Math.round(value);
  }
}

export function isDiscounted(discount: DiscountType): boolean {
  return discount !== 'none';
}

function applyDiscount(
  regular: Centavos,
  discount: DiscountType,
  pct: number,
  rounding: RoundingRule,
): Centavos {
  if (!isDiscounted(discount) || pct <= 0) return regular;
  return roundCentavos(regular * (1 - pct / 100), rounding);
}

/** Copies only the provenance fields that are set, so quotes stay small. */
function provenance(p: FareProvenance): FareProvenance {
  return {
    ...(p.evidence ? { evidence: p.evidence } : {}),
    ...(p.sourceUrl ? { sourceUrl: p.sourceUrl } : {}),
    ...(p.checkedAt ? { checkedAt: p.checkedAt } : {}),
  };
}

/** Whole kilometres charged after the base distance; a started kilometre counts. */
function chargedKm(distanceKm: number, baseKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) throw new RangeError(`Invalid distance: ${distanceKm}`);
  // Ignore floating noise like 4.0000001 km so it doesn't add a whole kilometre.
  const over = Math.max(0, distanceKm - baseKm);
  return over < 0.01 ? 0 : Math.ceil(over - 0.01);
}

/**
 * Distance-based fare (LTFRB style): base fare for the first `baseKm`,
 * then `perKm` for every succeeding kilometre or fraction of it.
 */
export function computeDistanceFare(
  rule: FareRule,
  distanceKm: number,
  discount: DiscountType = 'none',
): FareQuote {
  const extraKm = chargedKm(distanceKm, rule.baseKm);
  const raw = rule.baseFare + extraKm * rule.perKm;
  const regular = roundCentavos(raw, rule.rounding);
  const amount = applyDiscount(regular, discount, rule.discountPct, rule.rounding);
  return {
    amount,
    regular,
    discount,
    discountApplied: amount !== regular,
    source: `${rule.legalBasis} (effective ${rule.effectiveFrom})`,
    sample: Boolean(rule.sample),
    ...provenance(rule),
    breakdown: {
      baseFare: rule.baseFare,
      extraKm,
      perKm: rule.perKm,
      distanceKm: Math.round(distanceKm * 100) / 100,
    },
  };
}

/** The operator's published fare for a pair of places, in either direction. */
export function publishedFareQuote(fare: PublishedFare, discount: DiscountType = 'none', distanceKm?: number): FareQuote {
  const amount = isDiscounted(discount)
    ? fare.discounted ?? roundCentavos(fare.regular * 0.8, 'nearest_peso')
    : fare.regular;
  return {
    amount,
    regular: fare.regular,
    discount,
    discountApplied: amount !== fare.regular,
    source: `${fare.operator ? `${fare.operator} ` : ''}${fare.from} – ${fare.to} (effective ${fare.effectiveFrom})`,
    sample: fare.evidence !== 'official',
    ...provenance(fare),
    breakdown: {
      baseFare: fare.regular,
      extraKm: 0,
      perKm: 0,
      ...(distanceKm === undefined ? {} : { distanceKm: Math.round(distanceKm * 100) / 100 }),
    },
  };
}

export function findPublishedFare(
  fares: PublishedFare[] | undefined,
  a: string | undefined,
  b: string | undefined,
  mode: PublishedFare['mode'],
): PublishedFare | undefined {
  if (!fares || !a || !b || a === b) return undefined;
  return fares.find((f) => f.mode === mode && ((f.from === a && f.to === b) || (f.from === b && f.to === a)));
}

export function findFareRule(rules: FareRule[], id: string): FareRule | undefined {
  return rules.find((r) => r.id === id);
}

/** Equirectangular distance; accurate enough for zone lookup inside one town. */
function approxMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const x = ((bLng - aLng) * Math.PI) / 180 * Math.cos((((aLat + bLat) / 2) * Math.PI) / 180);
  const y = ((bLat - aLat) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * R;
}

/** The zone a point falls in (closest centre whose radius covers it), if any. */
export function zoneForPoint(
  matrix: TricycleMatrix,
  lat: number,
  lng: number,
): TricycleZone | undefined {
  let best: TricycleZone | undefined;
  let bestD = Infinity;
  for (const z of matrix.zones) {
    const d = approxMeters(lat, lng, z.lat, z.lng);
    if (d <= z.radiusM && d < bestD) {
      best = z;
      bestD = d;
    }
  }
  return best;
}

export interface TricycleQuote extends FareQuote {
  fromZone: string;
  toZone: string;
  specialTrip: boolean;
}

/**
 * Official tricycle fare between two zones, from the LGU matrix.
 * Rows are treated as symmetric (A→B equals B→A) unless both directions are listed.
 * Returns undefined when the matrix has no fare for the pair.
 */
export function tricycleFare(
  matrix: TricycleMatrix,
  fromZoneId: string,
  toZoneId: string,
  discount: DiscountType = 'none',
  opts: { specialTrip?: boolean } = {},
): TricycleQuote | undefined {
  const row =
    matrix.fares.find((f) => f.fromZone === fromZoneId && f.toZone === toZoneId) ??
    matrix.fares.find((f) => f.fromZone === toZoneId && f.toZone === fromZoneId);

  let regular: Centavos | undefined;
  const specialTrip = Boolean(opts.specialTrip);
  if (row) {
    regular = specialTrip ? row.specialTripFare ?? row.regularFare : row.regularFare;
  } else if (fromZoneId === toZoneId) {
    regular = matrix.minimumFare;
  }
  if (regular === undefined) return undefined;

  // Discounts apply to regular (shared) trips only, not to special trips.
  const amount = specialTrip
    ? regular
    : applyDiscount(regular, discount, matrix.discountPct, matrix.rounding);
  return {
    amount,
    regular,
    discount,
    discountApplied: amount !== regular,
    source: `${matrix.lguName} ${matrix.ordinanceNo} (effective ${matrix.effectiveFrom})`,
    sample: Boolean(matrix.sample),
    ...provenance(matrix),
    breakdown: { baseFare: regular, extraKm: 0, perKm: 0 },
    fromZone: fromZoneId,
    toZone: toZoneId,
    specialTrip,
  };
}

/** Tricycle fare by distance, for LGUs whose ordinance sets a base fare plus an amount per km. */
export function tricycleDistanceFare(
  matrix: TricycleMatrix,
  distanceKm: number,
  discount: DiscountType = 'none',
): FareQuote | undefined {
  const r = matrix.distanceRule;
  if (!r) return undefined;
  const extraKm = chargedKm(distanceKm, r.baseKm);
  const regular = roundCentavos(r.baseFare + extraKm * r.perKm, matrix.rounding);
  let amount = regular;
  if (isDiscounted(discount)) {
    amount =
      r.discountedBaseFare !== undefined
        ? roundCentavos(r.discountedBaseFare + extraKm * (r.discountedPerKm ?? r.perKm), matrix.rounding)
        : applyDiscount(regular, discount, matrix.discountPct, matrix.rounding);
  }
  return {
    amount,
    regular,
    discount,
    discountApplied: amount !== regular,
    source: `${matrix.lguName} ${matrix.ordinanceNo} (effective ${matrix.effectiveFrom})`,
    sample: Boolean(matrix.sample),
    ...provenance(matrix),
    breakdown: { baseFare: r.baseFare, extraKm, perKm: r.perKm, distanceKm: Math.round(distanceKm * 100) / 100 },
  };
}

/** Whether the matrix has a distance rule and the point is inside the area it covers. */
export function tricycleRuleCovers(matrix: TricycleMatrix, lat: number, lng: number): boolean {
  if (!matrix.distanceRule || !matrix.center) return false;
  return approxMeters(lat, lng, matrix.center.lat, matrix.center.lng) <= (matrix.radiusKm ?? 10) * 1000;
}

/**
 * How much more than the official fare was charged, for the overcharge report.
 * Returns 0 when the charge is at or below the official fare.
 */
export function overchargeAmount(charged: Centavos, official: Centavos): Centavos {
  return Math.max(0, charged - official);
}
