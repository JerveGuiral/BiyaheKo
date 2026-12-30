import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { SPEED_KMH } from '@biyaheko/router-lite';
import type { Sighting, WaitEstimate } from '@biyaheko/shared-types';
import { AppError } from '../common/problem.filter.js';
import { PacksService } from '../cities/packs.service.js';
import { MemoryStore, type SightingRow } from '../store/memory-store.js';
import { projectOnRoute, routeStops } from './route-geometry.js';

/** Sightings expire: a 20-minute-old "jeep passed here" is useless (plan §6.2). */
export const SIGHTING_TTL_MS = 20 * 60 * 1000;
/** Anti-abuse: the reporter must be near the route line (plan §13.3). */
export const MAX_OFFSET_FROM_ROUTE_M = 150;
const MAX_PER_USER_PER_10_MIN = 10;
const TRUSTED_REPUTATION = 20;

@Injectable()
export class SightingsService {
  constructor(
    private readonly store: MemoryStore,
    private readonly packs: PacksService,
  ) {}

  add(userId: string, s: Sighting, now = Date.now()): SightingRow {
    this.store.pruneSightings(now);
    const recentMine = this.store.sightings.filter((x) => x.userId === userId && now - x.at < 10 * 60_000);
    if (recentMine.length >= MAX_PER_USER_PER_10_MIN) throw new AppError(429, 'sighting_rate_limited');

    const pack = this.packs.get(s.cityId);
    if (s.kind === 'vehicle' || s.kind === 'queue') {
      if (!s.routeId) throw new AppError(400, 'route_required');
      const route = pack.routes.find((r) => r.id === s.routeId);
      if (!route) throw new AppError(404, 'route_not_found');
      const { offsetM } = projectOnRoute(routeStops(pack, route), s.location);
      if (offsetM > MAX_OFFSET_FROM_ROUTE_M) throw new AppError(422, 'too_far_from_route');
    }
    if (s.kind === 'flood' && !s.floodLevel) throw new AppError(400, 'flood_level_required');

    const row: SightingRow = {
      id: randomUUID(),
      userId,
      kind: s.kind,
      cityId: s.cityId,
      routeId: s.routeId,
      direction: s.direction,
      lat: s.location.lat,
      lng: s.location.lng,
      queueSize: s.queueSize,
      floodLevel: s.floodLevel,
      at: now,
      expiresAt: now + SIGHTING_TTL_MS,
    };
    this.store.sightings.push(row);
    return row;
  }

  /**
   * "Jeep spotted ~1.2 km away, ~6–9 min (3 reports)". Each sighting is moved forward
   * along the route by the time since it was reported; only vehicles still behind
   * the user count.
   */
  waitEstimate(
    cityId: string,
    routeId: string,
    position: { lat: number; lng: number },
    direction: 'forward' | 'reverse' = 'forward',
    now = Date.now(),
  ): WaitEstimate {
    this.store.pruneSightings(now);
    const pack = this.packs.get(cityId);
    const route = pack.routes.find((r) => r.id === routeId);
    if (!route) throw new AppError(404, 'route_not_found');
    const stops = routeStops(pack, route, direction);
    const speed = SPEED_KMH[route.mode];
    const me = projectOnRoute(stops, position);

    const upstream: Array<{ row: SightingRow; distKm: number }> = [];
    for (const row of this.store.sightings) {
      if (row.kind !== 'vehicle' || row.routeId !== routeId || row.cityId !== cityId) continue;
      if ((row.direction ?? 'forward') !== direction) continue;
      const seen = projectOnRoute(stops, row);
      const movedKm = (speed * (now - row.at)) / 3_600_000;
      const distKm = me.alongKm - (seen.alongKm + movedKm);
      if (distKm > 0) upstream.push({ row, distKm });
    }

    const empty: WaitEstimate = {
      routeId,
      reports: 0,
      newestAgeMin: null,
      etaMinMin: null,
      etaMaxMin: null,
      confirmed: false,
    };
    if (upstream.length === 0) return empty;

    upstream.sort((a, b) => a.distKm - b.distKm);
    const nearest = upstream[0]!;
    const etaMin = (nearest.distKm / speed) * 60;
    const reporters = new Set(upstream.map((u) => u.row.userId));
    const trusted = upstream.some((u) => (this.store.users.get(u.row.userId)?.reputation ?? 0) >= TRUSTED_REPUTATION);
    const newest = Math.max(...upstream.map((u) => u.row.at));
    return {
      routeId,
      reports: upstream.length,
      newestAgeMin: Math.round((now - newest) / 60_000),
      etaMinMin: Math.max(1, Math.floor(etaMin * 0.7)),
      etaMaxMin: Math.ceil(etaMin * 1.4) + 2,
      // Needs two independent reporters, or one trusted one (plan §13.3).
      confirmed: reporters.size >= 2 || trusted,
    };
  }

  floodReports(cityId: string, now = Date.now()): SightingRow[] {
    this.store.pruneSightings(now);
    return this.store.sightings.filter((s) => s.kind === 'flood' && s.cityId === cityId);
  }

  queueReports(cityId: string, now = Date.now()): SightingRow[] {
    this.store.pruneSightings(now);
    return this.store.sightings.filter((s) => s.kind === 'queue' && s.cityId === cityId);
  }
}
