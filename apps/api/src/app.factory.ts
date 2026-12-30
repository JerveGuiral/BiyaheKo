import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { ProblemFilter } from './common/problem.filter.js';
import { loadConfig, type AppConfig } from './config.js';

export async function createApp(
  config: AppConfig = loadConfig(),
  opts: { quiet?: boolean } = {},
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
    logger: opts.quiet ? false : config.production ? ['error', 'warn', 'log'] : ['error', 'warn', 'log', 'debug'],
  });
  app.setGlobalPrefix('v1', { exclude: ['health', 'privacy', 'delete-account', 'delete-account/code', 'delete-account/confirm'] });
  app.use(helmet());
  // Strict CORS: only the web admin / LGU dashboard origins. The mobile app doesn't need CORS.
  app.enableCors({ origin: config.corsOrigins, credentials: false });
  app.useBodyParser('json', { limit: '64kb' });
  app.useBodyParser('urlencoded', { limit: '4kb', extended: false });
  app.useGlobalFilters(new ProblemFilter());
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  return app;
}
