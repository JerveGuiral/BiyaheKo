import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createApp } from '../src/app.factory.js';
import { loadConfig } from '../src/config.js';

export const MODERATOR = '09170000001';
export const LGU_OFFICER = '09170000002';
export const OTHER_LGU_OFFICER = '09170000003';

export const UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), 'biyaheko-uploads-'));

export async function makeApp(): Promise<NestExpressApplication> {
  const config = loadConfig({
    NODE_ENV: 'test',
    RATE_LIMIT: 'off',
    MODERATOR_PHONES: MODERATOR,
    LGU_OFFICER_PHONES: `${LGU_OFFICER}:lgu-davao-city,${OTHER_LGU_OFFICER}:lgu-elsewhere`,
    UPLOAD_DIR,
  });
  const app = await createApp(config, { quiet: true });
  await app.init();
  return app;
}

let phoneCounter = 1000000;
/** A fresh commuter number per call so OTP cooldowns don't collide between tests. */
export function newPhone(): string {
  phoneCounter += 1;
  return `0918${String(phoneCounter).padStart(7, '0')}`;
}

export async function login(app: NestExpressApplication, phone = newPhone()) {
  const server = app.getHttpServer();
  const req = await request(server).post('/v1/auth/otp/request').send({ phone }).expect(202);
  const res = await request(server)
    .post('/v1/auth/otp/verify')
    .send({ phone, code: req.body.devCode })
    .expect(200);
  return res.body as { accessToken: string; refreshToken: string; user: { id: string; role: string; lguId?: string } };
}

export function overchargeReport(overrides: Record<string, unknown> = {}) {
  return {
    clientUuid: randomUUID(),
    type: 'overcharge',
    cityId: 'davao',
    vehicleNo: 'TRC-1234',
    fareCharged: 8000,
    fareOfficial: 4000,
    fromZoneId: 'z-sasa',
    toZoneId: 'z-airport',
    occurredAt: new Date().toISOString(),
    consent: true,
    ...overrides,
  };
}

/** A tiny valid JPEG with an EXIF (APP1) segment containing fake GPS text. */
export function jpegWithExif(): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const exifPayload = Buffer.from('Exif\0\0GPS 7.0688N 125.6035E home', 'latin1');
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), u16(exifPayload.length + 2), exifPayload]);
  const dqt = Buffer.concat([Buffer.from([0xff, 0xdb]), u16(67), Buffer.from([0x00]), Buffer.alloc(64, 1)]);
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x12, 0x34, 0xff, 0xd9]);
  return Buffer.concat([soi, app0, app1, dqt, sos]);
}

function u16(n: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n);
  return b;
}
