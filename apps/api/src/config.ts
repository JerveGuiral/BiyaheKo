import { randomBytes } from 'node:crypto';
import { phPhone } from '@biyaheko/shared-types';

export const CONFIG = Symbol('CONFIG');

export type SmsConfig = { dailyLimit: number } & (
  | { provider: 'semaphore'; apiKey: string; senderName?: string }
  | { provider: 'phone'; url: string; user: string; password: string }
);

export interface AppConfig {
  production: boolean;
  port: number;
  jwtSecret: string;
  piiKey: Buffer;
  hashSecret: string;
  /** Show the code in the app. Only in development, and only while no SMS provider is set. */
  otpDevEcho: boolean;
  sms?: SmsConfig;
  adminPhones: Set<string>;
  moderatorPhones: Set<string>;
  /** phone (+639…) → lguId */
  lguOfficers: Map<string, string>;
  corsOrigins: string[];
  /** Per-IP rate limits. Only ever disabled in automated tests. */
  rateLimit: boolean;
  uploadDir: string;
  /** File that keeps accounts and reports through restarts. Unset = memory only. */
  dataFile?: string;
  /** Shown on the public privacy and account-deletion pages. */
  operatorName?: string;
  contactEmail?: string;
}

function phones(list: string | undefined): string[] {
  return (list ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => phPhone.parse(s));
}

function secret(env: NodeJS.ProcessEnv, name: string, required: boolean, bytes = 32): string {
  const v = env[name];
  if (v && v.length >= 32) return v;
  if (required) throw new Error(`${name} must be set to at least 32 characters in production or when DATA_FILE is used`);
  // Development: an ephemeral secret. Tokens and encrypted data won't survive a restart.
  return randomBytes(bytes).toString('base64');
}

function smsConfig(env: NodeJS.ProcessEnv): SmsConfig | undefined {
  const provider = env.SMS_PROVIDER?.trim();
  if (!provider) return undefined;
  const need = (name: string) => {
    const v = env[name]?.trim();
    if (!v) throw new Error(`${name} must be set when SMS_PROVIDER=${provider}`);
    return v;
  };
  const dailyLimit = Number(env.SMS_DAILY_LIMIT?.trim() || 100);
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1) throw new Error('SMS_DAILY_LIMIT must be a whole number above 0');
  if (provider === 'semaphore') {
    const senderName = env.SEMAPHORE_SENDER_NAME?.trim();
    return { provider, dailyLimit, apiKey: need('SEMAPHORE_API_KEY'), ...(senderName ? { senderName } : {}) };
  }
  if (provider === 'phone') {
    const url = need('SMS_PHONE_URL').replace(/\/+$/, '');
    return { provider, dailyLimit, url, user: need('SMS_PHONE_USER'), password: need('SMS_PHONE_PASSWORD') };
  }
  throw new Error(`Unknown SMS_PROVIDER: ${provider} (use semaphore or phone)`);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const production = env.NODE_ENV === 'production';
  const dataFile = env.DATA_FILE?.trim() || undefined;
  // Saved data can only be read again with the same secrets.
  const fixed = production || Boolean(dataFile);
  const piiKey = Buffer.from(secret(env, 'PII_KEY', fixed), 'base64');
  if (piiKey.length !== 32) throw new Error('PII_KEY must be 32 bytes (base64-encoded)');

  const sms = smsConfig(env);

  const lguOfficers = new Map<string, string>();
  for (const pair of (env.LGU_OFFICER_PHONES ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const [phone, lguId] = pair.split(':');
    if (!phone || !lguId) throw new Error(`Bad LGU_OFFICER_PHONES entry: ${pair}`);
    lguOfficers.set(phPhone.parse(phone), lguId);
  }

  return {
    production,
    port: Number(env.PORT ?? 3000),
    jwtSecret: secret(env, 'JWT_SECRET', fixed),
    piiKey,
    hashSecret: secret(env, 'HASH_SECRET', fixed),
    // Never echo OTP codes in production, whatever the env says.
    otpDevEcho: !production && !sms && env.OTP_DEV_ECHO !== 'false',
    ...(sms ? { sms } : {}),
    adminPhones: new Set(phones(env.ADMIN_PHONES)),
    moderatorPhones: new Set(phones(env.MODERATOR_PHONES)),
    lguOfficers,
    corsOrigins: [
      ...(env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
      // The app's own browser preview (expo start --web). Never allowed in production.
      ...(production ? [] : ['http://localhost:8081', 'http://127.0.0.1:8081']),
    ],
    uploadDir: env.UPLOAD_DIR ?? '.data/uploads',
    rateLimit: production || env.RATE_LIMIT !== 'off',
    ...(dataFile ? { dataFile } : {}),
    ...(env.OPERATOR_NAME?.trim() ? { operatorName: env.OPERATOR_NAME.trim() } : {}),
    ...(env.CONTACT_EMAIL?.trim() ? { contactEmail: env.CONTACT_EMAIL.trim() } : {}),
  };
}
