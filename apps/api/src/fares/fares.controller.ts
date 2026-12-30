import { Controller, Get, Query } from '@nestjs/common';
import { baryaPrep, computeDistanceFare, tricycleDistanceFare, tricycleFare } from '@biyaheko/fare-engine';
import { discountType } from '@biyaheko/shared-types';
import { z } from 'zod';
import { AppError } from '../common/problem.filter.js';
import { cityParam } from '../common/query.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { PacksService } from '../cities/packs.service.js';

const calcQuery = z.object({
  city: cityParam,
  /** A fare rule id from the pack, or a mode (first rule for that mode). */
  rule: z.string().max(60).optional(),
  mode: z.enum(['jeep', 'modern_jeep', 'bus', 'bus_aircon', 'uv', 'train', 'ferry']).optional(),
  km: z.coerce.number().min(0).max(300),
  discount: discountType.default('none'),
});

const trikeQuery = z.object({
  city: cityParam,
  /** Zone ids, for LGUs with a zone-to-zone table. */
  from: z.string().max(40).optional(),
  to: z.string().max(40).optional(),
  /** Trip length, for LGUs that charge by distance. */
  km: z.coerce.number().min(0).max(50).optional(),
  discount: discountType.default('none'),
  special: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

@Controller('fares')
export class FaresController {
  constructor(private readonly packs: PacksService) {}

  /** F3: fare for one leg. */
  @Get('calc')
  calc(@Query(new ZodPipe(calcQuery)) q: z.infer<typeof calcQuery>) {
    const pack = this.packs.get(q.city);
    const rule = q.rule
      ? pack.fareRules.find((r) => r.id === q.rule)
      : pack.fareRules.find((r) => r.mode === (q.mode ?? 'jeep'));
    if (!rule) throw new AppError(404, 'fare_rule_not_found');
    const quote = computeDistanceFare(rule, q.km, q.discount);
    return { ruleId: rule.id, ...quote, barya: baryaPrep(quote.amount) };
  }

  /** F5: tricycle fare by distance or between two zones, with the ordinance it comes from. */
  @Get('tricycle')
  tricycle(@Query(new ZodPipe(trikeQuery)) q: z.infer<typeof trikeQuery>) {
    const pack = this.packs.get(q.city);
    const quote =
      q.km !== undefined
        ? tricycleDistanceFare(pack.tricycle, q.km, q.discount)
        : q.from && q.to
          ? tricycleFare(pack.tricycle, q.from, q.to, q.discount, { specialTrip: q.special })
          : undefined;
    if (!quote) throw new AppError(404, 'tricycle_fare_not_found');
    return { ...quote, barya: baryaPrep(quote.amount) };
  }

  @Get('tricycle/zones')
  zones(@Query(new ZodPipe(z.object({ city: cityParam }))) q: { city: string }) {
    const t = this.packs.get(q.city).tricycle;
    return {
      lguName: t.lguName,
      ordinanceNo: t.ordinanceNo,
      effectiveFrom: t.effectiveFrom,
      sample: Boolean(t.sample),
      evidence: t.evidence ?? null,
      sourceUrl: t.sourceUrl ?? null,
      distanceRule: t.distanceRule ?? null,
      zones: t.zones.map(({ id, name }) => ({ id, name })),
    };
  }
}
