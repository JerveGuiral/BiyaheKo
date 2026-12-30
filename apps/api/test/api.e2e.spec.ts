import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createReportSchema } from '@biyaheko/shared-types';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ReportsService } from '../src/reports/reports.service.js';
import { hasExif } from '../src/common/exif.js';
import { jpegWithExif, LGU_OFFICER, login, makeApp, MODERATOR, newPhone, OTHER_LGU_OFFICER, overchargeReport, UPLOAD_DIR } from './helpers.js';

let app: NestExpressApplication;
let server: ReturnType<NestExpressApplication['getHttpServer']>;

beforeAll(async () => {
  app = await makeApp();
  server = app.getHttpServer();
});
afterAll(async () => {
  await app.close();
});

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

describe('public endpoints', () => {
  it('lists cities and serves a pack with an ETag', async () => {
    const cities = await request(server).get('/v1/cities').expect(200);
    expect(cities.body.cities[0].id).toBe('davao');

    const manifest = await request(server).get('/v1/packs/davao/manifest').expect(200);
    const pack = await request(server).get('/v1/packs/davao').expect(200);
    expect(pack.headers.etag).toBe(`"${manifest.body.sha256}"`);
    await request(server).get('/v1/packs/davao').set('If-None-Match', pack.headers.etag).expect(304);
  });

  it('plans a route with steps, barya and wait estimates', async () => {
    const res = await request(server)
      .get('/v1/routes')
      .query({ from: '7.0185,125.4980', to: '7.0722,125.6130', sort: 'cheapest', discount: 'student', lang: 'en' })
      .expect(200);
    expect(res.body.options.length).toBeGreaterThan(0);
    const opt = res.body.options[0];
    expect(opt.steps).toHaveLength(opt.legs.length);
    expect(opt.steps.some((s: { title: string }) => s.title.includes('Ride the'))).toBe(true);
    expect(opt.waits.length).toBe(opt.legs.filter((l: { kind: string }) => l.kind === 'ride').length);
    expect(res.body.sample).toBe(true);
  });

  it('computes leg and tricycle fares', async () => {
    const leg = await request(server).get('/v1/fares/calc').query({ mode: 'jeep', km: 4.2 }).expect(200);
    expect(leg.body.amount).toBe(1600); // ₱14 + one started km at ₱2
    const trike = await request(server)
      .get('/v1/fares/tricycle')
      .query({ km: 5.2, discount: 'pwd' })
      .expect(200);
    expect(trike.body.amount).toBe(950); // ₱8 + 2 × ₱0.80, to the nearest ₱0.25
    expect(trike.body.evidence).toBe('official');
    expect(trike.body.source).toContain('Davao City');
    await request(server).get('/v1/fares/tricycle').query({ from: 'z-toril', to: 'z-panacan' }).expect(404);
  });

  it('answers errors as RFC 7807 problem+json', async () => {
    const res = await request(server).get('/v1/routes').query({ from: 'nope', to: '1,2' }).expect(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({ status: 400, code: 'validation_failed', messageKey: 'errors.validation_failed' });
    const notFound = await request(server).get('/v1/packs/atlantis').expect(404);
    expect(notFound.body.code).toBe('city_not_found');
  });

  it('sets security headers', async () => {
    const res = await request(server).get('/health').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('auth', () => {
  it('logs in with OTP and enforces a cooldown per number', async () => {
    const phone = newPhone();
    await request(server).post('/v1/auth/otp/request').send({ phone }).expect(202);
    const again = await request(server).post('/v1/auth/otp/request').send({ phone }).expect(429);
    expect(again.body.code).toBe('otp_cooldown');
  });

  it('rejects a wrong code and locks after too many attempts', async () => {
    const phone = newPhone();
    const { body } = await request(server).post('/v1/auth/otp/request').send({ phone }).expect(202);
    const wrong = body.devCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await request(server).post('/v1/auth/otp/verify').send({ phone, code: wrong }).expect(401);
    }
    await request(server).post('/v1/auth/otp/verify').send({ phone, code: body.devCode }).expect(429);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const tokens = await login(app);
    const rotated = await request(server).post('/v1/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(200);
    // Replaying the old token = theft: both old and new tokens die.
    const replay = await request(server).post('/v1/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(401);
    expect(replay.body.code).toBe('refresh_reused');
    await request(server).post('/v1/auth/refresh').send({ refreshToken: rotated.body.refreshToken }).expect(401);
  });

  it('requires a token for protected endpoints', async () => {
    await request(server).get('/v1/reports/mine').expect(401);
    await request(server).get('/v1/reports/mine').set(auth('garbage')).expect(401);
  });
});

describe('overcharge report flow (UC9)', () => {
  it('creates a report idempotently and runs auto-checks', async () => {
    const { accessToken } = await login(app);
    const body = overchargeReport({ vehicleNo: 'TRC-5001' });
    const first = await request(server).post('/v1/reports').set(auth(accessToken)).send(body).expect(201);
    expect(first.body.status).toBe('in_review');
    expect(first.body.vehicleNoMasked).toBe('TRC-•••1');
    expect(first.body.history.map((h: { to: string }) => h.to)).toEqual(['submitted', 'auto_checked', 'in_review']);

    // The offline queue re-sends the same report: no duplicate.
    const second = await request(server).post('/v1/reports').set(auth(accessToken)).send(body).expect(200);
    expect(second.body.id).toBe(first.body.id);
    const mine = await request(server).get('/v1/reports/mine').set(auth(accessToken)).expect(200);
    expect(mine.body.reports).toHaveLength(1);
  });

  it('rejects reports where the fare charged is not above the official fare', async () => {
    const { accessToken } = await login(app);
    const res = await request(server)
      .post('/v1/reports')
      .set(auth(accessToken))
      .send(overchargeReport({ vehicleNo: 'TRC-5002', fareCharged: 4000 }))
      .expect(201);
    expect(res.body.status).toBe('rejected');
  });

  it('requires consent and valid input', async () => {
    const { accessToken } = await login(app);
    const res = await request(server)
      .post('/v1/reports')
      .set(auth(accessToken))
      .send(overchargeReport({ consent: false }))
      .expect(400);
    expect(res.body.errors.some((e: { path: string }) => e.path === 'consent')).toBe(true);
  });

  it("does not let one user read another user's report (IDOR)", async () => {
    const alice = await login(app);
    const bob = await login(app);
    const r = await request(server)
      .post('/v1/reports')
      .set(auth(alice.accessToken))
      .send(overchargeReport({ vehicleNo: 'TRC-5003' }))
      .expect(201);
    await request(server).get(`/v1/reports/${r.body.id}`).set(auth(bob.accessToken)).expect(404);
    await request(server).get(`/v1/reports/${r.body.id}`).set(auth(alice.accessToken)).expect(200);
  });

  it('merges a second person reporting the same vehicle as corroboration', async () => {
    const a = await login(app);
    const b = await login(app);
    const first = await request(server)
      .post('/v1/reports')
      .set(auth(a.accessToken))
      .send(overchargeReport({ vehicleNo: 'TRC-7777' }))
      .expect(201);
    const dup = await request(server)
      .post('/v1/reports')
      .set(auth(b.accessToken))
      .send(overchargeReport({ vehicleNo: 'trc 7777' }))
      .expect(201);
    expect(dup.body.status).toBe('merged');

    const mod = await login(app, MODERATOR);
    const queue = await request(server).get('/v1/admin/moderation/reports').set(auth(mod.accessToken)).expect(200);
    const parent = queue.body.reports.find((r: { id: string }) => r.id === first.body.id);
    expect(parent.corroborations).toBe(1);
  });

  it('goes moderator → LGU → resolved, with LGU scoping', async () => {
    const commuter = await login(app);
    const report = await request(server)
      .post('/v1/reports')
      .set(auth(commuter.accessToken))
      .send(overchargeReport({ vehicleNo: 'TRC-9001', note: 'Siningil ako ng ₱80' }))
      .expect(201);

    // Commuters can't moderate.
    await request(server)
      .patch(`/v1/admin/moderation/reports/${report.body.id}`)
      .set(auth(commuter.accessToken))
      .send({ decision: 'forward' })
      .expect(403);

    const mod = await login(app, MODERATOR);
    expect(mod.user.role).toBe('moderator');
    const queue = await request(server).get('/v1/admin/moderation/reports').set(auth(mod.accessToken)).expect(200);
    const item = queue.body.reports.find((r: { id: string }) => r.id === report.body.id);
    expect(item.vehicleNo).toBe('TRC-9001');
    expect(JSON.stringify(item)).not.toContain('+639');

    await request(server)
      .patch(`/v1/admin/moderation/reports/${report.body.id}`)
      .set(auth(mod.accessToken))
      .send({ decision: 'forward', remark: 'Complete evidence' })
      .expect(200);

    const officer = await login(app, LGU_OFFICER);
    expect(officer.user).toMatchObject({ role: 'lgu_officer', lguId: 'lgu-davao-city' });
    const lguList = await request(server).get('/v1/lgu/reports').set(auth(officer.accessToken)).expect(200);
    expect(lguList.body.reports.map((r: { id: string }) => r.id)).toContain(report.body.id);

    // An officer from another LGU sees nothing and can't act on it.
    const other = await login(app, OTHER_LGU_OFFICER);
    const otherList = await request(server).get('/v1/lgu/reports').set(auth(other.accessToken)).expect(200);
    expect(otherList.body.reports).toHaveLength(0);
    await request(server)
      .patch(`/v1/lgu/reports/${report.body.id}`)
      .set(auth(other.accessToken))
      .send({ decision: 'action_taken' })
      .expect(404);

    await request(server)
      .patch(`/v1/lgu/reports/${report.body.id}`)
      .set(auth(officer.accessToken))
      .send({ decision: 'action_taken', remark: 'Driver summoned' })
      .expect(200);
    // Final states can't change again.
    await request(server)
      .patch(`/v1/lgu/reports/${report.body.id}`)
      .set(auth(officer.accessToken))
      .send({ decision: 'no_action' })
      .expect(409);

    const mine = await request(server).get(`/v1/reports/${report.body.id}`).set(auth(commuter.accessToken)).expect(200);
    expect(mine.body.status).toBe('action_taken');

    const stats = await request(server).get('/v1/lgu/stats').set(auth(officer.accessToken)).expect(200);
    expect(stats.body.byStatus.action_taken).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(stats.body)).not.toContain('TRC-');
  });

  it('strips EXIF from evidence photos and rejects non-JPEG files', async () => {
    const { accessToken } = await login(app);
    const r = await request(server)
      .post('/v1/reports')
      .set(auth(accessToken))
      .send(overchargeReport({ vehicleNo: 'TRC-4242' }))
      .expect(201);
    const photo = jpegWithExif();
    expect(hasExif(photo)).toBe(true);
    const up = await request(server)
      .post(`/v1/reports/${r.body.id}/evidence`)
      .set(auth(accessToken))
      .attach('photo', photo, { filename: 'plate.jpg', contentType: 'image/jpeg' })
      .expect(201);
    expect(up.body.metadataStripped).toBe(true);

    // What landed on disk has no EXIF and no GPS text.
    const dir = path.join(UPLOAD_DIR, r.body.id);
    const stored = readFileSync(path.join(dir, readdirSync(dir)[0]!));
    expect(hasExif(stored)).toBe(false);
    expect(stored.toString('latin1')).not.toContain('GPS');
    expect(stored.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));

    await request(server)
      .post(`/v1/reports/${r.body.id}/evidence`)
      .set(auth(accessToken))
      .attach('photo', Buffer.from('not an image'), { filename: 'x.png', contentType: 'image/png' })
      .expect(415);
  });
});

describe('live sightings', () => {
  it('estimates the wait from an upstream sighting', async () => {
    const a = await login(app);
    const b = await login(app);
    // Two commuters see a Toril → Bankerohan jeep near Ulas.
    for (const user of [a, b]) {
      await request(server)
        .post('/v1/sightings')
        .set(auth(user.accessToken))
        .send({ kind: 'vehicle', cityId: 'davao', routeId: 'toril-bankerohan', direction: 'forward', location: { lat: 7.042, lng: 125.556 } })
        .expect(201);
    }
    // Someone waiting at Matina Crossing, further along the route.
    const wait = await request(server)
      .get('/v1/routes/toril-bankerohan/wait')
      .query({ lat: 7.057, lng: 125.588, direction: 'forward' })
      .expect(200);
    expect(wait.body.reports).toBe(2);
    expect(wait.body.confirmed).toBe(true);
    expect(wait.body.etaMinMin).toBeGreaterThan(0);
    expect(wait.body.etaMaxMin).toBeGreaterThan(wait.body.etaMinMin);

    // Waiting before the sighting point (Toril): that jeep has already passed.
    const behind = await request(server)
      .get('/v1/routes/toril-bankerohan/wait')
      .query({ lat: 7.0183, lng: 125.4977, direction: 'forward' })
      .expect(200);
    expect(behind.body.reports).toBe(0);
  });

  it('rejects sightings far from the route', async () => {
    const a = await login(app);
    const res = await request(server)
      .post('/v1/sightings')
      .set(auth(a.accessToken))
      .send({ kind: 'vehicle', cityId: 'davao', routeId: 'toril-bankerohan', location: { lat: 7.12, lng: 125.66 } })
      .expect(422);
    expect(res.body.code).toBe('too_far_from_route');
  });

  it('shows crowd flood reports as unverified advisories', async () => {
    const a = await login(app);
    await request(server)
      .post('/v1/sightings')
      .set(auth(a.accessToken))
      .send({ kind: 'flood', cityId: 'davao', floodLevel: 'knee', location: { lat: 7.06, lng: 125.59 } })
      .expect(201);
    const adv = await request(server).get('/v1/advisories').query({ city: 'davao' }).expect(200);
    const crowd = adv.body.advisories.filter((x: { id: string }) => x.id.startsWith('crowd-'));
    expect(crowd.length).toBeGreaterThan(0);
    expect(crowd.every((x: { verified: boolean }) => x.verified === false)).toBe(true);
  });
});

describe('corrections (F10)', () => {
  it('accepts a correction and lets a moderator decide it', async () => {
    const u = await login(app);
    const c = await request(server)
      .post('/v1/corrections')
      .set(auth(u.accessToken))
      .send({ cityId: 'davao', routeId: 'matina-roxas', kind: 'route_wrong', message: 'Hindi na dumadaan sa Bankerohan' })
      .expect(201);
    const mod = await login(app, MODERATOR);
    const list = await request(server).get('/v1/admin/moderation/corrections').set(auth(mod.accessToken)).expect(200);
    const item = list.body.corrections.find((x: { id: string }) => x.id === c.body.id);
    expect(item).toBeDefined();
    expect(item.userId).toBeUndefined();
    await request(server)
      .patch(`/v1/admin/moderation/corrections/${c.body.id}`)
      .set(auth(mod.accessToken))
      .send({ decision: 'accepted' })
      .expect(200);
  });
});

describe('reporting without a login', () => {
  const key = () => randomBytes(32).toString('hex');
  const device = (deviceKey: string) => request(server).post('/v1/auth/device').send({ deviceKey });

  it('gives one phone one account, and keeps it when the app asks again', async () => {
    const k = key();
    const first = await device(k).expect(200);
    expect(first.body.user.role).toBe('commuter');
    const bearer = { Authorization: `Bearer ${first.body.accessToken}` };
    const report = await request(server).post('/v1/reports').set(bearer).send(overchargeReport({ vehicleNo: 'DEV-1001' })).expect(201);
    const again = await device(k).expect(200);
    expect(again.body.user.id).toBe(first.body.user.id);
    const mine = await request(server).get('/v1/reports/mine').set({ Authorization: `Bearer ${again.body.accessToken}` }).expect(200);
    expect(mine.body.reports.map((r: { id: string }) => r.id)).toEqual([report.body.id]);
    // Another phone sees nothing of it.
    const other = await device(key()).expect(200);
    await request(server).get(`/v1/reports/${report.body.id}`).set({ Authorization: `Bearer ${other.body.accessToken}` }).expect(404);
  });

  it('marks the report as not verified for moderators, and gives no staff access', async () => {
    const { body } = await device(key()).expect(200);
    const bearer = { Authorization: `Bearer ${body.accessToken}` };
    const r = await request(server).post('/v1/reports').set(bearer).send(overchargeReport({ vehicleNo: 'DEV-1002' })).expect(201);
    await request(server).get('/v1/admin/moderation/reports').set(bearer).expect(403);
    const mod = await login(app, MODERATOR);
    const queue = await request(server).get('/v1/admin/moderation/reports').set({ Authorization: `Bearer ${mod.accessToken}` }).expect(200);
    expect(queue.body.reports.find((x: { id: string }) => x.id === r.body.id).verifiedReporter).toBe(false);
  });

  it('deletes everything the phone sent', async () => {
    const k = key();
    const { body } = await device(k).expect(200);
    const bearer = { Authorization: `Bearer ${body.accessToken}` };
    await request(server).post('/v1/reports').set(bearer).send(overchargeReport({ vehicleNo: 'DEV-1003' })).expect(201);
    const gone = await request(server).delete('/v1/me').set(bearer).expect(200);
    expect(gone.body.deletedReports).toBe(1);
    expect((await device(k).expect(200)).body.user.id).not.toBe(body.user.id);
  });

  it('takes 8 reports a day from an unverified phone, more from a verified one', async () => {
    const reports = app.get(ReportsService);
    const start = Date.now() - 23 * 3600_000;
    const send = (userId: string, i: number) => {
      const at = new Date(start + i * 2 * 3600_000);
      return reports.create(userId, createReportSchema.parse(overchargeReport({ vehicleNo: `${userId.slice(0, 6)}${i}`, occurredAt: at.toISOString() })), at).report.status;
    };
    const phone = (await device(key()).expect(200)).body.user.id;
    const verified = (await login(app)).user.id;
    const nine = [...Array(9).keys()];
    expect(nine.map((i) => send(phone, i)).filter((s) => s === 'rejected')).toHaveLength(1);
    expect(nine.map((i) => send(verified, i))).not.toContain('rejected');
  });

  it('refuses a weak key', async () => {
    await device('1234').expect(400);
  });
});
