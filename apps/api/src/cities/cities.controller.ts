import { Controller, Get, Headers, Param, Query, Res } from '@nestjs/common';
import { searchPlaces } from '@biyaheko/router-lite';
import type { Response } from 'express';
import { z } from 'zod';
import { cityParam, latLngParam } from '../common/query.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { PacksService } from './packs.service.js';

const geocodeQuery = z.object({
  city: cityParam,
  q: z.string().trim().min(2).max(80),
  near: latLngParam.optional(),
});

@Controller()
export class CitiesController {
  constructor(private readonly packs: PacksService) {}

  @Get('cities')
  cities() {
    return { cities: this.packs.list() };
  }

  /** ~1 KB manifest the app checks at launch to decide whether to download a new pack. */
  @Get('packs/:city/manifest')
  manifest(@Param('city', new ZodPipe(cityParam)) city: string) {
    return this.packs.manifest(city);
  }

  /** Full pack download, with an ETag so unchanged packs cost a 304. */
  @Get('packs/:city')
  pack(
    @Param('city', new ZodPipe(cityParam)) city: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() res: Response,
  ) {
    const p = this.packs.loadedPack(city);
    const etag = `"${p.sha256}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=300');
    if (ifNoneMatch === etag) {
      res.status(304).end();
      return;
    }
    res.type('application/json').send(p.body);
  }

  @Get('geocode')
  geocode(@Query(new ZodPipe(geocodeQuery)) q: z.infer<typeof geocodeQuery>) {
    return { results: searchPlaces(this.packs.get(q.city), q.q, { near: q.near, limit: 8 }) };
  }
}
