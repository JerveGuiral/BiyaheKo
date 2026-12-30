import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.factory.js';
import { loadConfig } from '../src/config.js';
import { login, MODERATOR, newPhone, overchargeReport } from './helpers.js';

const dir = mkdtempSync(path.join(os.tmpdir(), 'biyaheko-'));
const key = () => randomBytes(32).toString('base64');
const env = {
  JWT_SECRET: key(), PII_KEY: key(), HASH_SECRET: key(), RATE_LIMIT: 'off', MODERATOR_PHONES: MODERATOR,
  DATA_FILE: path.join(dir, 'store.bin'), UPLOAD_DIR: path.join(dir, 'uploads'), OPERATOR_NAME: 'Test <b>Operator</b>', CONTACT_EMAIL: 'privacy@example.test',
};
const start = async () => {
  const app = await createApp(loadConfig(env), { quiet: true });
  await app.init();
  return app;
};
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

let app: NestExpressApplication;
beforeAll(async () => {
  app = await start();
});
afterAll(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('browser access', () => {
  const preview = 'http://localhost:8081';
  it('lets the browser preview read answers in development, and no other site', async () => {
    const server = app.getHttpServer();
    const ok = await request(server).get('/v1/advisories?city=davao').set('Origin', preview).expect(200);
    expect(ok.headers['access-control-allow-origin']).toBe(preview);
    const other = await request(server).get('/v1/advisories?city=davao').set('Origin', 'https://example.test').expect(200);
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('does not allow the preview in production', () => {
    expect(loadConfig({ ...env, NODE_ENV: 'production' }).corsOrigins).not.toContain(preview);
  });
});

describe('account deletion', () => {
  it('removes the account, its reports and its tokens', async () => {
    const server = app.getHttpServer();
    const phone = newPhone();
    const me = await login(app, phone);
    const report = await request(server).post('/v1/reports').set(auth(me.accessToken)).send(overchargeReport({ vehicleNo: 'TRC-1234' })).expect(201);

    await request(server).delete('/v1/me').expect(401);
    const res = await request(server).delete('/v1/me').set(auth(me.accessToken)).expect(200);
    expect(res.body).toEqual({ deletedReports: 1, anonymisedReports: 0 });

    // Neither the old access token nor the refresh token works any more.
    await request(server).get('/v1/reports/mine').set(auth(me.accessToken)).expect(401);
    await request(server).post('/v1/auth/refresh').send({ refreshToken: me.refreshToken }).expect(401);
    const mod = await login(app, MODERATOR);
    const queue = await request(server).get('/v1/admin/moderation/reports').set(auth(mod.accessToken)).expect(200);
    expect(queue.body.reports.map((r: { id: string }) => r.id)).not.toContain(report.body.id);
  });

  it('keeps a report the city already has, without the reporter', async () => {
    const server = app.getHttpServer();
    const me = await login(app, newPhone());
    const report = await request(server).post('/v1/reports').set(auth(me.accessToken)).send(overchargeReport({ vehicleNo: 'TRC-5678', note: 'my private note' })).expect(201);
    const mod = await login(app, MODERATOR);
    await request(server).patch(`/v1/admin/moderation/reports/${report.body.id}`).set(auth(mod.accessToken)).send({ decision: 'forward' }).expect(200);
    const res = await request(server).delete('/v1/me').set(auth(me.accessToken)).expect(200);
    expect(res.body).toEqual({ deletedReports: 0, anonymisedReports: 1 });
  });

  it('works from the web page, without the app', async () => {
    const server = app.getHttpServer();
    const phone = newPhone();
    const me = await login(app, phone);
    const first = await request(server).get('/delete-account').expect(200);
    expect(first.headers['content-type']).toContain('text/html');
    const bad = await request(server).post('/delete-account/code').type('form').send({ phone: '<script>1</script>' }).expect(200);
    expect(bad.text).toContain('not a valid');
    expect(bad.text).not.toContain('<script>');
    const wrong = await request(server).post('/delete-account/confirm').type('form').send({ phone, code: '000000' }).expect(200);
    expect(wrong.text).not.toContain('is deleted');
    await request(server).get('/v1/reports/mine').set(auth(me.accessToken)).expect(200);

    const other = newPhone();
    const sent = await request(server).post('/v1/auth/otp/request').send({ phone: other }).expect(202);
    const done = await request(server).post('/delete-account/confirm').type('form').send({ phone: other, code: sent.body.devCode }).expect(200);
    expect(done.text).toContain('is deleted');
  });

  it('shows the operator and contact on the privacy page, escaped', async () => {
    const res = await request(app.getHttpServer()).get('/privacy').expect(200);
    expect(res.text).toContain('privacy@example.test');
    expect(res.text).not.toContain('<b>Operator</b>');
  });
});

describe('data file', () => {
  it('keeps accounts and reports through a restart, with phone numbers encrypted', async () => {
    const phone = newPhone();
    const me = await login(app, phone);
    const report = await request(app.getHttpServer()).post('/v1/reports').set(auth(me.accessToken)).send(overchargeReport({ vehicleNo: 'TRC-7777' })).expect(201);
    await app.close();
    expect(readFileSync(env.DATA_FILE).includes(phone.slice(1))).toBe(false);

    app = await start();
    const mine = await request(app.getHttpServer()).get('/v1/reports/mine').set(auth(me.accessToken)).expect(200);
    expect(mine.body.reports.map((r: { id: string }) => r.id)).toEqual([report.body.id]);
    expect(Number.isNaN(Date.parse(mine.body.reports[0].createdAt))).toBe(false);
  });

  it('refuses to start without fixed secrets', () => {
    expect(() => loadConfig({ DATA_FILE: 'x.bin' })).toThrow(/PII_KEY/);
  });
});
