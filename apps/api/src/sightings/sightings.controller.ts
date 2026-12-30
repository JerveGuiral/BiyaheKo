import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { sightingSchema, type Sighting } from '@biyaheko/shared-types';
import { z } from 'zod';
import { AuthGuard, CurrentUser } from '../auth/guards.js';
import type { JwtClaims } from '../auth/auth.service.js';
import { cityParam } from '../common/query.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { SightingsService } from './sightings.service.js';

const liveQuery = z.object({ city: cityParam });

@Controller()
export class SightingsController {
  constructor(private readonly sightings: SightingsService) {}

  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('sightings')
  add(@CurrentUser() user: JwtClaims, @Body(new ZodPipe(sightingSchema)) body: Sighting) {
    const row = this.sightings.add(user.sub, body);
    // Anonymous on the way out: no user id.
    return { id: row.id, kind: row.kind, expiresAt: new Date(row.expiresAt).toISOString() };
  }

  /** Live layer for the map: queue and flood reports, anonymised. */
  @Get('live')
  live(@Query(new ZodPipe(liveQuery)) q: z.infer<typeof liveQuery>) {
    const strip = (s: { id: string; kind: string; routeId?: string; lat: number; lng: number; queueSize?: number; floodLevel?: string; at: number }) => ({
      id: s.id,
      kind: s.kind,
      routeId: s.routeId,
      lat: s.lat,
      lng: s.lng,
      queueSize: s.queueSize,
      floodLevel: s.floodLevel,
      ageMin: Math.round((Date.now() - s.at) / 60_000),
    });
    return {
      queues: this.sightings.queueReports(q.city).map(strip),
      floods: this.sightings.floodReports(q.city).map(strip),
    };
  }
}
