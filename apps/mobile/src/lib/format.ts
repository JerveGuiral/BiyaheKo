import type { Leg } from '@biyaheko/router-lite';

/** Minutes for one step, waiting included. */
export function legMinutes(l: Leg): number {
  return l.kind === 'ride' ? l.waitMinutes + l.rideMinutes : l.minutes;
}

/** "850 m", "2.4 km" */
export function fmtDist(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`;
}

/** "3:45 PM", `minutes` from now. */
export function clockIn(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
}

/** Between 7 PM and 5 AM. */
export function isNight(d = new Date()): boolean {
  return d.getHours() >= 19 || d.getHours() < 5;
}
