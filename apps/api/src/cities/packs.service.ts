import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { intercity, packs } from '@biyaheko/data';
import { mergePacks, validatePack, type CityPack } from '@biyaheko/router-lite';
import type { PackManifest } from '@biyaheko/shared-types';
import { AppError } from '../common/problem.filter.js';

interface LoadedPack {
  pack: CityPack;
  body: string;
  sha256: string;
}

/** Region pack id: every Mindanao city plus the intercity network, for trips across city lines. */
export const REGION_ID = 'mindanao';

/**
 * Serves city packs. The MVP bundles the JSON packs from @biyaheko/data; production
 * builds SQLite packs from Postgres in a worker, signs them and puts them on a CDN.
 */
@Injectable()
export class PacksService {
  private readonly loaded = new Map<string, LoadedPack>();

  constructor() {
    const cities = Object.entries(packs as Record<string, CityPack>);
    for (const [id, pack] of cities) this.add(id, pack);
    const ic = intercity as CityPack | undefined;
    const all = cities.map(([, p]) => p);
    const base = ic?.meta ?? all[0]!.meta;
    this.add(
      REGION_ID,
      mergePacks(ic ? [...all, ic] : all, {
        cityId: REGION_ID,
        cityName: 'Mindanao',
        version: Math.max(ic?.meta.version ?? 1, ...all.map((p) => p.meta.version)),
        generatedAt: base.generatedAt,
        sample: true,
        notice: base.notice,
        region: 'Mindanao',
        attribution: base.attribution,
      }),
    );
  }

  private add(id: string, pack: CityPack) {
    const errors = validatePack(pack);
    if (errors.length) throw new Error(`City pack ${id} is invalid:\n${errors.join('\n')}`);
    const body = JSON.stringify(pack);
    this.loaded.set(id, { pack, body, sha256: createHash('sha256').update(body).digest('hex') });
  }

  get(cityId: string): CityPack {
    return this.loadedPack(cityId).pack;
  }

  loadedPack(cityId: string): LoadedPack {
    const p = this.loaded.get(cityId);
    if (!p) throw new AppError(404, 'city_not_found', `No city pack for "${cityId}"`);
    return p;
  }

  list() {
    return [...this.loaded.values()]
      .filter(({ pack }) => pack.meta.kind !== 'region')
      .map(({ pack }) => ({
        id: pack.meta.cityId,
        name: pack.meta.cityName,
        region: pack.meta.region,
        province: pack.meta.province,
        center: pack.meta.center,
        packVersion: pack.meta.version,
        sample: pack.meta.sample,
        lguId: pack.tricycle.lguId,
        routes: pack.routes.length,
      }));
  }

  manifest(cityId: string): PackManifest {
    const p = this.loadedPack(cityId);
    return {
      cityId,
      version: p.pack.meta.version,
      sizeBytes: Buffer.byteLength(p.body),
      sha256: p.sha256,
      url: `/v1/packs/${cityId}`,
      sample: p.pack.meta.sample,
    };
  }

  /** LGU that receives reports for a city (one LGU per city in the MVP). */
  lguFor(cityId: string): string {
    return this.get(cityId).tricycle.lguId;
  }
}
