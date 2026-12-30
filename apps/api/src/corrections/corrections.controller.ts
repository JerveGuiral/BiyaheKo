import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import { correctionSchema, type Correction } from '@biyaheko/shared-types';
import { AuthGuard, CurrentUser } from '../auth/guards.js';
import type { JwtClaims } from '../auth/auth.service.js';
import { PacksService } from '../cities/packs.service.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { MemoryStore } from '../store/memory-store.js';

/** F10: "This route is wrong / this jeep no longer passes here", reviewed by a moderator. */
@UseGuards(AuthGuard)
@Controller('corrections')
export class CorrectionsController {
  constructor(
    private readonly store: MemoryStore,
    private readonly packs: PacksService,
  ) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  create(@CurrentUser() user: JwtClaims, @Body(new ZodPipe(correctionSchema)) body: Correction) {
    this.packs.get(body.cityId); // 404 for unknown cities
    const row = {
      id: randomUUID(),
      userId: user.sub,
      cityId: body.cityId,
      routeId: body.routeId,
      stopId: body.stopId,
      kind: body.kind,
      message: body.message,
      location: body.location,
      status: 'open' as const,
      createdAt: new Date(),
    };
    this.store.corrections.set(row.id, row);
    return { id: row.id, status: row.status };
  }
}
