import { haversineM } from './geo';
import type { LatLng, Leg } from './types';

/** Alert distance for "Malapit na ang babaan mo" (UC14). */
export const STOP_ALERT_M = 300;

export interface LegProgress {
  /** Straight-line metres to where this leg ends. */
  distanceToEndM: number;
  /** For rides: stops still ahead, including the alighting stop. */
  stopsRemaining: number | null;
  /** True when the user should get ready to alight. */
  alert: boolean;
  /** True when the user is basically there (within 60 m). */
  arrived: boolean;
}

function legEnd(leg: Leg): LatLng {
  return leg.kind === 'ride' ? leg.alight : leg.to;
}

export function legProgress(leg: Leg, position: LatLng, alertM = STOP_ALERT_M): LegProgress {
  const end = legEnd(leg);
  const distanceToEndM = Math.round(haversineM(position, end));
  let stopsRemaining: number | null = null;
  if (leg.kind === 'ride') {
    const seq = [leg.board, ...leg.intermediateStops, leg.alight];
    let nearest = 0;
    let best = Infinity;
    seq.forEach((s, i) => {
      const d = haversineM(position, s);
      if (d < best) {
        best = d;
        nearest = i;
      }
    });
    stopsRemaining = seq.length - 1 - nearest;
  }
  return {
    distanceToEndM,
    stopsRemaining,
    alert: distanceToEndM <= alertM,
    arrived: distanceToEndM <= 60,
  };
}

/**
 * Battery rule from the plan: sample GPS every 15–30 s, more often only near a stop.
 * Returns the next sampling interval in milliseconds.
 */
export function gpsIntervalMs(distanceToEndM: number): number {
  if (distanceToEndM <= 800) return 5_000;
  if (distanceToEndM <= 2_000) return 15_000;
  return 30_000;
}
