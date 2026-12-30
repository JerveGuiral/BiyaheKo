import { Injectable } from '@nestjs/common';
import type { Advisory, ReportStatus, Role } from '@biyaheko/shared-types';

/**
 * In-memory persistence for the MVP / local development.
 *
 * Production replaces this with PostgreSQL 16 + PostGIS (users, reports, events,
 * corrections, audit log) and Redis with TTLs (OTP codes, sightings). Services only
 * talk to this class, so the swap is contained here. Shapes mirror the ERD in plan §8.
 */

export interface UserRow {
  id: string;
  /** Hash of what identifies the account: the phone number, or the app's device key. */
  phoneHash: string;
  /** Only for accounts that proved a mobile number (city staff). Missing = not verified. */
  phoneEnc?: string;
  role: Role;
  lguId?: string;
  reputation: number;
  createdAt: Date;
}

export interface OtpRow {
  phoneHash: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  sentAt: number[];
}

export interface RefreshRow {
  tokenHash: string;
  userId: string;
  familyId: string;
  expiresAt: number;
  usedAt?: number;
  revoked: boolean;
}

export interface ReportRow {
  id: string;
  clientUuid: string;
  userId: string;
  lguId: string;
  cityId: string;
  type: string;
  vehicleNoEnc: string;
  vehicleNoHash: string;
  vehicleNoMasked: string;
  fareCharged?: number;
  fareOfficial?: number;
  fromZoneId?: string;
  toZoneId?: string;
  location?: { lat: number; lng: number };
  occurredAt: Date;
  note?: string;
  status: ReportStatus;
  mergedInto?: string;
  corroborations: number;
  evidence: Array<{ id: string; path: string; bytes: number; at: Date }>;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReportEventRow {
  id: string;
  reportId: string;
  from: ReportStatus | null;
  to: ReportStatus;
  actorId: string | 'system';
  remark?: string;
  at: Date;
}

export interface SightingRow {
  id: string;
  userId: string;
  kind: 'vehicle' | 'queue' | 'flood';
  cityId: string;
  routeId?: string;
  direction?: 'forward' | 'reverse';
  lat: number;
  lng: number;
  queueSize?: number;
  floodLevel?: string;
  at: number;
  expiresAt: number;
}

export interface CorrectionRow {
  id: string;
  userId: string;
  cityId: string;
  routeId?: string;
  stopId?: string;
  kind: string;
  message: string;
  location?: { lat: number; lng: number };
  status: 'open' | 'accepted' | 'rejected';
  createdAt: Date;
}

export interface AuditRow {
  id: string;
  actorId: string;
  action: string;
  target: string;
  at: Date;
  detail?: Record<string, unknown>;
}

@Injectable()
export class MemoryStore {
  readonly users = new Map<string, UserRow>();
  readonly usersByPhoneHash = new Map<string, string>();
  readonly otps = new Map<string, OtpRow>();
  readonly refreshTokens = new Map<string, RefreshRow>();
  readonly reports = new Map<string, ReportRow>();
  readonly reportsByClientUuid = new Map<string, string>();
  readonly reportEvents: ReportEventRow[] = [];
  readonly sightings: SightingRow[] = [];
  readonly corrections = new Map<string, CorrectionRow>();
  readonly advisories: Advisory[] = [];
  /** Append-only: who did what to which report or data (plan §13.2, repudiation). */
  readonly audit: AuditRow[] = [];

  /** Remove expired sightings (Redis would do this with key TTLs). */
  pruneSightings(now = Date.now()): void {
    for (let i = this.sightings.length - 1; i >= 0; i--) {
      if (this.sightings[i]!.expiresAt <= now) this.sightings.splice(i, 1);
    }
  }
}
