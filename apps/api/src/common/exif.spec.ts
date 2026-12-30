import { describe, expect, it } from 'vitest';
import { jpegWithExif } from '../../test/helpers.js';
import { decrypt, encrypt, maskVehicle } from './crypto.js';
import { hasExif, stripJpegMetadata } from './exif.js';
import { randomBytes } from 'node:crypto';

describe('stripJpegMetadata', () => {
  it('removes APP1 (EXIF) and keeps the image segments', () => {
    const input = jpegWithExif();
    const out = stripJpegMetadata(input);
    expect(hasExif(input)).toBe(true);
    expect(hasExif(out)).toBe(false);
    expect(out.length).toBeLessThan(input.length);
    expect(out.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
  });
  it('rejects non-JPEG input', () => {
    expect(() => stripJpegMetadata(Buffer.from('GIF89a'))).toThrow('not_a_jpeg');
  });
  it('rejects truncated segments', () => {
    expect(() => stripJpegMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x10, 0x00]))).toThrow('corrupt_jpeg');
  });
});

describe('PII encryption', () => {
  it('round-trips and never repeats ciphertext', () => {
    const key = randomBytes(32);
    const a = encrypt(key, 'TRC-1234');
    expect(a).not.toBe(encrypt(key, 'TRC-1234'));
    expect(decrypt(key, a)).toBe('TRC-1234');
    expect(() => decrypt(randomBytes(32), a)).toThrow();
  });
  it('masks vehicle numbers', () => {
    expect(maskVehicle('TRC-1234')).toBe('TRC-•••4');
  });
});
