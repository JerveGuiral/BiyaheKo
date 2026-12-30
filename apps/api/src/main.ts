import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Logger } from '@nestjs/common';
import { createApp } from './app.factory.js';
import { loadConfig } from './config.js';

async function bootstrap() {
  // apps/api/.env, if there is one. Variables that are already set win.
  const envFile = fileURLToPath(new URL('../.env', import.meta.url));
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const config = loadConfig();
  const app = await createApp(config);
  app.enableShutdownHooks(); // saves the data file on Ctrl+C or a redeploy
  await app.listen(config.port, '0.0.0.0');
  const log = new Logger('BiyaheKo');
  log.log(`API listening on http://localhost:${config.port}/v1  (health: /health)`);
  if (config.sms) log.log(`Login codes are sent by text (${config.sms.provider}).`);
  else if (config.otpDevEcho) log.warn('Development mode: no text is sent, OTP codes are returned in responses.');
  else log.warn('SMS_PROVIDER is not set: nobody can log in.');
  if (!config.dataFile) log.warn('DATA_FILE is not set: accounts and reports are lost when the server stops.');
}

void bootstrap();
