/** All money values in this package are integer centavos (₱1.00 = 100). */
export type Centavos = number;

export type RideMode =
  | 'jeep'
  | 'modern_jeep'
  | 'bus'
  | 'bus_aircon'
  | 'uv'
  | 'train'
  | 'ferry';

export type Mode = RideMode | 'tricycle' | 'walk';

export type DiscountType = 'none' | 'student' | 'senior' | 'pwd';

/**
 * How a computed fare is rounded.
 * - nearest_25c: nearest ₱0.25 (LTFRB fare matrices are published in ₱0.25 steps)
 * - up_25c: always up to the next ₱0.25
 * - nearest_peso / up_peso: whole pesos
 * - none: keep centavos
 */
export type RoundingRule = 'nearest_25c' | 'up_25c' | 'nearest_peso' | 'up_peso' | 'none';

/**
 * How far a fare can be trusted. Shown to riders next to every amount.
 * - official: read on the regulator's or the LGU's own page or document
 * - reported: from news or an operator's published list; the official document was not checked
 * - estimate: our own calculation, because no fare for this trip was found
 */
export type FareEvidence = 'official' | 'reported' | 'estimate';

export interface FareProvenance {
  evidence?: FareEvidence;
  /** Page the numbers were read from. */
  sourceUrl?: string;
  /** ISO date someone last compared the numbers with that page. */
  checkedAt?: string;
}

/**
 * A distance-based fare rule (jeep, bus, UV...). Stored as DATA, never hard-coded:
 * regulators change these, so every rule carries its legal basis and effective date.
 */
export interface FareRule extends FareProvenance {
  id: string;
  mode: RideMode;
  /** Minimum fare covering the first `baseKm` kilometres. */
  baseFare: Centavos;
  baseKm: number;
  /** Added for every succeeding kilometre (a started kilometre counts). */
  perKm: Centavos;
  /** Discount for student / senior / PWD, in percent (20 under RA 11314, RA 9994, RA 10754). */
  discountPct: number;
  rounding: RoundingRule;
  legalBasis: string;
  effectiveFrom: string; // ISO date
  /** True when the values are placeholders that must be verified before release. */
  sample?: boolean;
}

export interface TricycleZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Simple circular zone for the MVP; polygons come with PostGIS. */
  radiusM: number;
}

export interface TricycleFareRow {
  fromZone: string;
  toZone: string;
  regularFare: Centavos;
  /** "Special trip" / pakyaw fare when the passenger hires the whole tricycle. */
  specialTripFare?: Centavos;
}

/**
 * Tricycle fare by distance. Several LGUs (Davao City, General Santos) set a base fare plus an
 * amount per kilometre instead of a zone-to-zone table.
 */
export interface TricycleDistanceRule {
  baseFare: Centavos;
  baseKm: number;
  perKm: Centavos;
  /** Discounted values as printed in the ordinance; without them `discountPct` is applied. */
  discountedBaseFare?: Centavos;
  discountedPerKm?: Centavos;
}

export interface TricycleMatrix extends FareProvenance {
  lguId: string;
  lguName: string;
  ordinanceNo: string;
  effectiveFrom: string;
  discountPct: number;
  rounding: RoundingRule;
  /** Fare when origin and destination are in the same zone and no row exists. */
  minimumFare: Centavos;
  distanceRule?: TricycleDistanceRule;
  /** Area the distance rule covers (needed to find the right LGU inside a region pack). */
  center?: { lat: number; lng: number };
  radiusKm?: number;
  zones: TricycleZone[];
  fares: TricycleFareRow[];
  sample?: boolean;
}

export interface FareQuote extends FareProvenance {
  /** What this passenger should pay (after discount and rounding). */
  amount: Centavos;
  /** Regular fare before discount (rounded). */
  regular: Centavos;
  discount: DiscountType;
  discountApplied: boolean;
  /** Human-readable source, e.g. "LTFRB MC 2023-xxx, effective 2023-10-08". */
  source: string;
  sample: boolean;
  breakdown: {
    baseFare: Centavos;
    extraKm: number;
    perKm: Centavos;
    distanceKm?: number;
  };
}

/**
 * A fare an operator publishes for a pair of places (long-distance buses), which replaces the
 * per-kilometre calculation. Pairs work in both directions.
 */
export interface PublishedFare extends FareProvenance {
  from: string;
  to: string;
  mode: RideMode;
  regular: Centavos;
  discounted?: Centavos;
  operator?: string;
  effectiveFrom: string;
  note?: string;
}

export interface BaryaItem {
  denomination: Centavos;
  count: number;
  kind: 'coin' | 'bill';
}
