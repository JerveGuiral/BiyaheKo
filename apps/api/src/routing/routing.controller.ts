import { Controller, Get, Param, Query } from '@nestjs/common';
import { baryaPrep } from '@biyaheko/fare-engine';
import { planTrips, stepText, type Itinerary } from '@biyaheko/router-lite';
import { discountType, sortBy } from '@biyaheko/shared-types';
import { z } from 'zod';
import { cityParam, langParam, latLngParam } from '../common/query.js';
import { AppError } from '../common/problem.filter.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { PacksService } from '../cities/packs.service.js';
import { routeStops } from '../sightings/route-geometry.js';
import { SightingsService } from '../sightings/sightings.service.js';

const planQuery = z.object({
  city: cityParam,
  from: latLngParam,
  to: latLngParam,
  fromLabel: z.string().max(80).optional(),
  toLabel: z.string().max(80).optional(),
  sort: sortBy.default('fastest'),
  discount: discountType.default('none'),
  lang: langParam,
  limit: z.coerce.number().int().min(1).max(10).default(5),
});

const routeQuery = z.object({ city: cityParam });
const waitQuery = z.object({
  city: cityParam,
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  direction: z.enum(['forward', 'reverse']).default('forward'),
});

/**
 * F1–F4 online. The MVP plans with router-lite over the city pack, the same code the
 * app runs offline, so online and offline answers match. Production proxies to
 * OpenTripPlanner 2 here and keeps router-lite as the fallback.
 */
@Controller('routes')
export class RoutingController {
  constructor(
    private readonly packs: PacksService,
    private readonly sightings: SightingsService,
  ) {}

  @Get()
  plan(@Query(new ZodPipe(planQuery)) q: z.infer<typeof planQuery>) {
    const pack = this.packs.get(q.city);
    const itineraries = planTrips(
      pack,
      { ...q.from, label: q.fromLabel ?? 'Pinanggalingan' },
      { ...q.to, label: q.toLabel ?? 'Destinasyon' },
      { sort: q.sort, discount: q.discount, limit: q.limit },
    );
    return {
      city: q.city,
      sample: pack.meta.sample,
      options: itineraries.map((it) => this.decorate(q.city, it, q.lang)),
    };
  }

  @Get(':id')
  route(@Param('id') id: string, @Query(new ZodPipe(routeQuery)) q: z.infer<typeof routeQuery>) {
    const pack = this.packs.get(q.city);
    const route = pack.routes.find((r) => r.id === id);
    if (!route) throw new AppError(404, 'route_not_found');
    return { ...route, stops: routeStops(pack, route) };
  }

  @Get(':id/wait')
  wait(@Param('id') id: string, @Query(new ZodPipe(waitQuery)) q: z.infer<typeof waitQuery>) {
    return this.sightings.waitEstimate(q.city, id, { lat: q.lat, lng: q.lng }, q.direction);
  }

  private decorate(cityId: string, it: Itinerary, lang: 'tl' | 'en' | 'ceb') {
    return {
      ...it,
      steps: it.legs.map((leg) => ({
        ...stepText(leg, lang),
        barya: 'fare' in leg ? baryaPrep(leg.fare.amount) : [],
      })),
      waits: it.legs.flatMap((leg) =>
        leg.kind === 'ride' ? [this.sightings.waitEstimate(cityId, leg.routeId, leg.board, leg.direction)] : [],
      ),
    };
  }
}
