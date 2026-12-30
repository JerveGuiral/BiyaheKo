import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Salted HMAC-SHA256 for lookups (phone → user, vehicle → duplicates) without storing plaintext. */
export function hmac(secret: string, value: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** AES-256-GCM. Output: base64url(iv | tag | ciphertext). */
export function encrypt(key: Buffer, plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString('base64url');
}

export function decrypt(key: Buffer, payload: string): string {
  const buf = Buffer.from(payload, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8');
}

/** "TRC-1234" → "TRC-•••4"; "+639171234567" → "+63917•••••67" */
export function maskVehicle(v: string): string {
  if (v.length <= 4) return '•'.repeat(v.length);
  return v.slice(0, 4) + '•'.repeat(Math.max(1, v.length - 5)) + v.slice(-1);
}

export function maskPhone(p: string): string {
  return p.slice(0, 6) + '•'.repeat(Math.max(0, p.length - 8)) + p.slice(-2);
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}
