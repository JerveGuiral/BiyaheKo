import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.factory.js';
import { loadConfig } from '../src/config.js';
import { newPhone } from './helpers.js';

const SEMAPHORE = { SMS_PROVIDER: 'semaphore', SEMAPHORE_API_KEY: 'test-key', SEMAPHORE_SENDER_NAME: 'BIYAHEKO' };
const PHONE = { SMS_PROVIDER: 'phone', SMS_PHONE_URL: 'http://192.0.2.1:8080/', SMS_PHONE_USER: 'sms', SMS_PHONE_PASSWORD: 'secret' };
const sent = [{ message_id: 1, status: 'Pending' }];

let app: NestExpressApplication | undefined;
afterEach(async () => {
  vi.unstubAllGlobals();
  await app?.close();
  app = undefined;
});

/** Starts the API with a stand-in for the SMS provider; no real text is ever sent. */
async function start(env: Record<string, string>, answer: () => Response | Promise<Response>) {
  const provider = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => answer());
  vi.stubGlobal('fetch', provider);
  app = await createApp(loadConfig({ NODE_ENV: 'test', RATE_LIMIT: 'off', ...env }), { quiet: true });
  await app.init();
  const server = app.getHttpServer();
  const ask = (phone: string) => request(server).post('/v1/auth/otp/request').send({ phone });
  const verify = (phone: string, code: string) => request(server).post('/v1/auth/otp/verify').send({ phone, code });
  return { provider, ask, verify };
}

describe('login codes by text', () => {
  it('Semaphore: texts the code, never returns it, and the texted code logs in', async () => {
    const { provider, ask, verify } = await start(SEMAPHORE, () => Response.json(sent));
    const phone = newPhone();
    const res = await ask(phone).expect(202);
    expect(res.body).toEqual({ sent: true });
    const [url, init] = provider.mock.calls[0]!;
    expect(url).toBe('https://api.semaphore.co/api/v4/otp');
    const body = init.body as URLSearchParams;
    expect(body.get('number')).toBe(`63${phone.slice(1)}`);
    expect(body.get('sendername')).toBe('BIYAHEKO');
    expect(body.get('message')).toContain('{otp}');
    await verify(phone, body.get('code')!).expect(200);
  });

  it('gateway phone: sends the code from the SIM with its login', async () => {
    const { provider, ask, verify } = await start(PHONE, () => new Response('{}', { status: 202 }));
    const phone = newPhone();
    expect((await ask(phone).expect(202)).body).toEqual({ sent: true });
    const [url, init] = provider.mock.calls[0]!;
    expect(url).toBe('http://192.0.2.1:8080/message');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from('sms:secret').toString('base64')}`);
    const body = JSON.parse(String(init.body)) as { textMessage: { text: string }; phoneNumbers: string[] };
    expect(body.phoneNumbers).toEqual([`+63${phone.slice(1)}`]);
    await verify(phone, body.textMessage.text.match(/\d{6}/)![0]).expect(200);
  });

  it.each([
    ['refuses the key', () => Response.json({ apikey: ['The selected apikey is invalid.'] })],
    ['answers with an error', () => new Response('down', { status: 500 })],
    ['cannot be reached', () => Promise.reject(new Error('offline'))],
  ])('says so when the provider %s, and lets the user try again at once', async (_name, bad) => {
    let answer: () => Response | Promise<Response> = bad;
    const { ask } = await start(SEMAPHORE, () => answer());
    const phone = newPhone();
    expect((await ask(phone).expect(503)).body.code).toBe('sms_failed');
    answer = () => Response.json(sent);
    await ask(phone).expect(202);
  });

  it('stops at the daily limit', async () => {
    const { provider, ask } = await start({ ...SEMAPHORE, SMS_DAILY_LIMIT: '1' }, () => Response.json(sent));
    await ask(newPhone()).expect(202);
    await ask(newPhone()).expect(503);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('refuses to pretend when codes are neither texted nor shown', async () => {
    const { ask } = await start({ OTP_DEV_ECHO: 'false' }, () => Response.json(sent));
    await ask(newPhone()).expect(503);
  });

  it('checks the settings at start', () => {
    expect(() => loadConfig({ SMS_PROVIDER: 'semaphore' })).toThrow('SEMAPHORE_API_KEY');
    expect(() => loadConfig({ SMS_PROVIDER: 'pigeon' })).toThrow('pigeon');
  });
});
