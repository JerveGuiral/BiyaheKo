import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomInt, randomUUID } from 'node:crypto';
import type { AuthTokens, Role } from '@biyaheko/shared-types';
import { CONFIG, type AppConfig } from '../config.js';
import { encrypt, hmac, randomToken, safeEqual } from '../common/crypto.js';
import { AppError } from '../common/problem.filter.js';
import { MemoryStore, type UserRow } from '../store/memory-store.js';
import { SmsService } from './sms.service.js';

export const ACCESS_TTL_S = 15 * 60;
const REFRESH_TTL_MS = 30 * 24 * 3600 * 1000;
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_PER_HOUR = 5;
const OTP_MAX_ATTEMPTS = 5;

export interface JwtClaims {
  sub: string;
  role: Role;
  lguId?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly store: MemoryStore,
    private readonly jwt: JwtService,
    private readonly sms: SmsService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  private phoneHash(phone: string): string {
    return hmac(this.config.hashSecret, `phone:${phone}`);
  }

  /** Sends a 6-digit OTP. Throttled per number to stop SMS bombing (plan §13.2). */
  async requestOtp(phone: string, now = Date.now()): Promise<{ sent: true; devCode?: string }> {
    const phoneHash = this.phoneHash(phone);
    const prev = this.store.otps.get(phoneHash);
    const recent = (prev?.sentAt ?? []).filter((t) => now - t < 3600_000);
    if (recent.length && now - recent[recent.length - 1]! < OTP_COOLDOWN_MS) {
      throw new AppError(429, 'otp_cooldown', 'Wait a minute before requesting another code.');
    }
    if (recent.length >= OTP_MAX_PER_HOUR) {
      throw new AppError(429, 'otp_hourly_limit');
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    this.store.otps.set(phoneHash, {
      phoneHash,
      codeHash: hmac(this.config.hashSecret, `otp:${phoneHash}:${code}`),
      expiresAt: now + OTP_TTL_MS,
      attempts: 0,
      sentAt: [...recent, now],
    });
    try {
      await this.sms.sendOtp(phone, code);
    } catch (e) {
      // Nothing was sent: an earlier code stays valid and the user may try again at once.
      if (prev) this.store.otps.set(phoneHash, prev);
      else this.store.otps.delete(phoneHash);
      throw e;
    }
    return this.config.otpDevEcho ? { sent: true, devCode: code } : { sent: true };
  }

  async verifyOtp(phone: string, code: string, now = Date.now()): Promise<AuthTokens> {
    const phoneHash = this.phoneHash(phone);
    const otp = this.store.otps.get(phoneHash);
    if (!otp || otp.expiresAt < now) throw new AppError(401, 'otp_expired');
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      this.store.otps.delete(phoneHash);
      throw new AppError(429, 'otp_too_many_attempts');
    }
    otp.attempts += 1;
    if (!safeEqual(otp.codeHash, hmac(this.config.hashSecret, `otp:${phoneHash}:${code}`))) {
      throw new AppError(401, 'otp_invalid');
    }
    this.store.otps.delete(phoneHash);
    const user = this.findOrCreateUser(phone, phoneHash);
    return this.issueTokens(user, randomUUID());
  }

  /**
   * Reporting without a login: the app sends its own random key and gets an ordinary commuter account.
   * The same key always gives the same account, so a lost answer or an expired token loses nothing.
   */
  async deviceLogin(deviceKey: string): Promise<AuthTokens> {
    const keyHash = hmac(this.config.hashSecret, `device:${deviceKey}`);
    const existingId = this.store.usersByPhoneHash.get(keyHash);
    let user = existingId ? this.store.users.get(existingId) : undefined;
    if (!user) {
      user = { id: randomUUID(), phoneHash: keyHash, role: 'commuter', reputation: 0, createdAt: new Date() };
      this.store.users.set(user.id, user);
      this.store.usersByPhoneHash.set(keyHash, user.id);
    }
    return this.issueTokens(user, randomUUID());
  }

  private roleFor(phone: string): { role: Role; lguId?: string } {
    if (this.config.adminPhones.has(phone)) return { role: 'admin' };
    if (this.config.moderatorPhones.has(phone)) return { role: 'moderator' };
    const lguId = this.config.lguOfficers.get(phone);
    if (lguId) return { role: 'lgu_officer', lguId };
    return { role: 'commuter' };
  }

  private findOrCreateUser(phone: string, phoneHash: string): UserRow {
    const { role, lguId } = this.roleFor(phone);
    const existingId = this.store.usersByPhoneHash.get(phoneHash);
    if (existingId) {
      const u = this.store.users.get(existingId)!;
      // Role changes in config apply at next login.
      u.role = role;
      u.lguId = lguId;
      return u;
    }
    const user: UserRow = {
      id: randomUUID(),
      phoneHash,
      phoneEnc: encrypt(this.config.piiKey, phone),
      role,
      lguId,
      reputation: 0,
      createdAt: new Date(),
    };
    this.store.users.set(user.id, user);
    this.store.usersByPhoneHash.set(phoneHash, user.id);
    return user;
  }

  private async issueTokens(user: UserRow, familyId: string): Promise<AuthTokens> {
    const claims: JwtClaims = { sub: user.id, role: user.role, ...(user.lguId ? { lguId: user.lguId } : {}) };
    const accessToken = await this.jwt.signAsync(claims, { expiresIn: ACCESS_TTL_S });
    const refreshToken = randomToken(32);
    this.store.refreshTokens.set(hmac(this.config.hashSecret, refreshToken), {
      tokenHash: hmac(this.config.hashSecret, refreshToken),
      userId: user.id,
      familyId,
      expiresAt: Date.now() + REFRESH_TTL_MS,
      revoked: false,
    });
    return {
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TTL_S,
      user: { id: user.id, role: user.role, ...(user.lguId ? { lguId: user.lguId } : {}) },
    };
  }

  /**
   * Refresh-token rotation with reuse detection: presenting an already-used token
   * means it was stolen, so the whole token family is revoked.
   */
  async refresh(refreshToken: string): Promise<AuthTokens> {
    const row = this.store.refreshTokens.get(hmac(this.config.hashSecret, refreshToken));
    if (!row || row.revoked || row.expiresAt < Date.now()) throw new AppError(401, 'refresh_invalid');
    if (row.usedAt) {
      this.revokeFamily(row.familyId);
      throw new AppError(401, 'refresh_reused');
    }
    row.usedAt = Date.now();
    const user = this.store.users.get(row.userId);
    if (!user) throw new AppError(401, 'refresh_invalid');
    return this.issueTokens(user, row.familyId);
  }

  logout(refreshToken: string): void {
    const row = this.store.refreshTokens.get(hmac(this.config.hashSecret, refreshToken));
    if (row) this.revokeFamily(row.familyId);
  }

  private revokeFamily(familyId: string): void {
    for (const r of this.store.refreshTokens.values()) if (r.familyId === familyId) r.revoked = true;
  }

  async verifyAccess(token: string): Promise<JwtClaims> {
    let claims: JwtClaims;
    try {
      claims = await this.jwt.verifyAsync<JwtClaims>(token);
    } catch {
      throw new AppError(401, 'token_invalid');
    }
    // A token outlives a deleted account by up to 15 minutes: it must not work any more.
    if (!this.store.users.has(claims.sub)) throw new AppError(401, 'token_invalid');
    return claims;
  }
}
