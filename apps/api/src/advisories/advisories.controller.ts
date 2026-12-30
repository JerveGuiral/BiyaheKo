import { Controller, Get, Query } from '@nestjs/common';
import type { Advisory } from '@biyaheko/shared-types';
import { z } from 'zod';
import { cityParam } from '../common/query.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { SightingsService } from '../sightings/sightings.service.js';
import { MemoryStore } from '../store/memory-store.js';

const query = z.object({ city: cityParam });

const FLOOD_TEXT: Record<string, string> = {
  gutter: 'Baha hanggang gutter – passable',
  knee: 'Baha hanggang tuhod – mag-ingat',
  waist: 'Baha hanggang baywang – iwasan',
  not_passable: 'Hindi madaanan',
};

/**
 * F12 (Phase 2 preview). Verified advisories come from an ingest job (PAGASA, LGU and
 * DepEd posts) in production; the MVP serves what is in the store plus live crowd
 * flood reports, which are always labelled unverified.
 */
@Controller('advisories')
export class AdvisoriesController {
  constructor(
    private readonly store: MemoryStore,
    private readonly sightings: SightingsService,
  ) {}

  @Get()
  list(@Query(new ZodPipe(query)) q: z.infer<typeof query>) {
    const now = Date.now();
    const official = this.store.advisories.filter((a) => a.cityId === q.city && Date.parse(a.validUntil) > now);
    const crowd: Advisory[] = this.sightings.floodReports(q.city, now).map((s) => ({
      id: `crowd-${s.id}`,
      cityId: s.cityId,
      kind: 'flood',
      title: FLOOD_TEXT[s.floodLevel ?? 'knee'] ?? 'Baha',
      body: 'Report mula sa commuter. Hindi pa beripikado.',
      area: { lat: s.lat, lng: s.lng, radiusM: 200 },
      verified: false,
      createdAt: new Date(s.at).toISOString(),
      validUntil: new Date(s.expiresAt).toISOString(),
    }));
    return { advisories: [...official, ...crowd], fetchedAt: new Date(now).toISOString() };
  }
}
