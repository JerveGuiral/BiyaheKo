import type { LatLng } from './types';

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversineM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Streets are not straight lines: scale straight-line distance to a road estimate. */
export const ROAD_FACTOR = 1.25;
export const WALK_FACTOR = 1.3;

/** Typical speeds in km/h. Davao rush hour averaged ~14 km/h (TomTom 2025). */
export const SPEED_KMH = {
  walk: 4.8,
  jeep: 15,
  modern_jeep: 15,
  bus: 17,
  bus_aircon: 17,
  uv: 20,
  train: 30,
  ferry: 15,
  tricycle: 15,
} as const;

export function minutesFor(km: number, kmh: number): number {
  return (km / kmh) * 60;
}

export function walkMeters(a: LatLng, b: LatLng): number {
  return haversineM(a, b) * WALK_FACTOR;
}
