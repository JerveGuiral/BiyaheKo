import { Controller, Get, Inject, Module, type DynamicModule, type OnModuleInit } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AccountController, PublicPagesController } from './account/account.controller.js';
import { AccountService } from './account/account.service.js';
import { AdminController } from './admin/admin.controller.js';
import { AdvisoriesController } from './advisories/advisories.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { AuthGuard } from './auth/guards.js';
import { SmsService } from './auth/sms.service.js';
import { CitiesController } from './cities/cities.controller.js';
import { PacksService } from './cities/packs.service.js';
import { CONFIG, type AppConfig } from './config.js';
import { CorrectionsController } from './corrections/corrections.controller.js';
import { FaresController } from './fares/fares.controller.js';
import { LguController } from './lgu/lgu.controller.js';
import { ReportsController } from './reports/reports.controller.js';
import { ReportsService } from './reports/reports.service.js';
import { RoutingController } from './routing/routing.controller.js';
import { SightingsController } from './sightings/sightings.controller.js';
import { SightingsService } from './sightings/sightings.service.js';
import { MemoryStore } from './store/memory-store.js';
import { openStore, SnapshotService } from './store/snapshot.js';

@Controller('health')
class HealthController {
  @Get()
  health() {
    return { ok: true, at: new Date().toISOString() };
  }
}

/** Development seed: one clearly-labelled sample advisory so the Live tab isn't empty. */
class DevSeed implements OnModuleInit {
  constructor(
    @Inject(MemoryStore) private readonly store: MemoryStore,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  onModuleInit() {
    if (this.config.production || this.store.advisories.length) return;
    const now = Date.now();
    this.store.advisories.push({
      id: 'sample-flood-bangkal',
      cityId: 'davao',
      kind: 'flood',
      title: '[SAMPLE] Baha sa Bangkal – iwasan',
      body: 'Sample advisory for development. Real advisories come from PAGASA and verified LGU posts.',
      area: { lat: 7.0555, lng: 125.577, radiusM: 400 },
      verified: false,
      createdAt: new Date(now).toISOString(),
      validUntil: new Date(now + 7 * 24 * 3600_000).toISOString(),
    });
  }
}

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        JwtModule.register({ secret: config.jwtSecret, signOptions: { issuer: 'biyaheko' }, verifyOptions: { issuer: 'biyaheko' } }),
        // Global per-IP limit; sensitive endpoints set tighter ones with @Throttle.
        ThrottlerModule.forRoot({
          throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
          skipIf: () => !config.rateLimit,
        }),
      ],
      controllers: [
        HealthController,
        AuthController,
        CitiesController,
        RoutingController,
        FaresController,
        ReportsController,
        SightingsController,
        AdvisoriesController,
        CorrectionsController,
        AdminController,
        LguController,
        AccountController,
        PublicPagesController,
      ],
      providers: [
        { provide: CONFIG, useValue: config },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: MemoryStore, useFactory: () => openStore(config.dataFile) },
        SnapshotService,
        AccountService,
        PacksService,
        SmsService,
        AuthService,
        AuthGuard,
        ReportsService,
        SightingsService,
        DevSeed,
      ],
    };
  }
}
