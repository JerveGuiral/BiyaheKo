import { Inject, Injectable } from '@nestjs/common';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { overchargeAmount } from '@biyaheko/fare-engine';
import {
  canTransition,
  type CreateReport,
  type ReportStatus,
  type ReportSummary,
} from '@biyaheko/shared-types';
import { CONFIG, type AppConfig } from '../config.js';
import { decrypt, encrypt, hmac, maskVehicle } from '../common/crypto.js';
import { stripJpegMetadata } from '../common/exif.js';
import { AppError } from '../common/problem.filter.js';
import { PacksService } from '../cities/packs.service.js';
import { MemoryStore, type ReportRow } from '../store/memory-store.js';

const DUPLICATE_WINDOW_MS = 2 * 3600 * 1000;
const BURST_WINDOW_MS = 3600 * 1000;
const BURST_LIMIT = 5;
/** Reports a day from a phone without a verified number. */
const UNVERIFIED_DAILY_LIMIT = 8;
const DAY_MS = 24 * 3600 * 1000;
const MAX_EVIDENCE_PER_REPORT = 3;

@Injectable()
export class ReportsService {
  constructor(
    private readonly store: MemoryStore,
    private readonly packs: PacksService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * UC9. Idempotent by clientUuid: the offline queue may send the same report twice,
   * and the second call returns the first report instead of creating another.
   */
  create(userId: string, input: CreateReport, now = new Date()): { report: ReportSummary; created: boolean } {
    const existingId = this.store.reportsByClientUuid.get(input.clientUuid);
    if (existingId) {
      const existing = this.store.reports.get(existingId)!;
      if (existing.userId !== userId) throw new AppError(409, 'client_uuid_conflict');
      return { report: this.summary(existing), created: false };
    }
    const lguId = this.packs.lguFor(input.cityId);
    const occurredAt = new Date(input.occurredAt);
    if (occurredAt.getTime() > now.getTime() + 5 * 60_000) throw new AppError(400, 'occurred_in_future');

    const row: ReportRow = {
      id: randomUUID(),
      clientUuid: input.clientUuid,
      userId,
      lguId,
      cityId: input.cityId,
      type: input.type,
      vehicleNoEnc: encrypt(this.config.piiKey, input.vehicleNo),
      vehicleNoHash: hmac(this.config.hashSecret, `vehicle:${lguId}:${input.vehicleNo.replace(/[\s-]/g, '')}`),
      vehicleNoMasked: maskVehicle(input.vehicleNo),
      fareCharged: input.fareCharged,
      fareOfficial: input.fareOfficial,
      fromZoneId: input.fromZoneId,
      toZoneId: input.toZoneId,
      location: input.location,
      occurredAt,
      note: input.note,
      status: 'submitted',
      corroborations: 0,
      evidence: [],
      createdAt: now,
      updatedAt: now,
    };
    this.store.reports.set(row.id, row);
    this.store.reportsByClientUuid.set(row.clientUuid, row.id);
    this.addEvent(row, null, 'submitted', 'system');

    // Production runs this in a BullMQ worker; the MVP runs it inline.
    this.autoCheck(row, now);
    return { report: this.summary(row), created: true };
  }

  /** Duplicate / spam / sanity checks (plan §5.2: Submitted → AutoChecked → …). */
  private autoCheck(row: ReportRow, now: Date): void {
    this.transition(row, 'auto_checked', 'system');

    const mine = [...this.store.reports.values()].filter((r) => r.userId === row.userId && r.id !== row.id);
    const within = (ms: number) => mine.filter((r) => now.getTime() - r.createdAt.getTime() < ms).length;
    if (within(BURST_WINDOW_MS) >= BURST_LIMIT) {
      this.transition(row, 'rejected', 'system', 'burst_from_one_account');
      return;
    }
    if (!this.verifiedReporter(row) && within(DAY_MS) >= UNVERIFIED_DAILY_LIMIT) {
      this.transition(row, 'rejected', 'system', 'daily_limit_unverified');
      return;
    }
    if (
      row.type === 'overcharge' &&
      row.fareCharged !== undefined &&
      row.fareOfficial !== undefined &&
      overchargeAmount(row.fareCharged, row.fareOfficial) === 0
    ) {
      this.transition(row, 'rejected', 'system', 'charged_not_above_official');
      return;
    }
    // Same vehicle, same LGU, open report in the last 2 hours → merge as corroboration.
    const dup = [...this.store.reports.values()].find(
      (r) =>
        r.id !== row.id &&
        r.vehicleNoHash === row.vehicleNoHash &&
        r.type === row.type &&
        ['in_review', 'forwarded_to_lgu'].includes(r.status) &&
        Math.abs(r.occurredAt.getTime() - row.occurredAt.getTime()) < DUPLICATE_WINDOW_MS,
    );
    if (dup) {
      // The same person reporting twice adds nothing; a different person corroborates.
      if (dup.userId !== row.userId) dup.corroborations += 1;
      row.mergedInto = dup.id;
      this.transition(row, 'merged', 'system', `merged_into:${dup.id}`);
      return;
    }
    this.transition(row, 'in_review', 'system');
  }

  transition(row: ReportRow, to: ReportStatus, actorId: string, remark?: string): void {
    if (!canTransition(row.status, to)) {
      throw new AppError(409, 'invalid_status_transition', `${row.status} → ${to}`);
    }
    const from = row.status;
    row.status = to;
    row.updatedAt = new Date();
    this.addEvent(row, from, to, actorId, remark);
    if (actorId !== 'system') {
      this.store.audit.push({
        id: randomUUID(),
        actorId,
        action: `report.${to}`,
        target: row.id,
        at: new Date(),
        ...(remark ? { detail: { remark } } : {}),
      });
    }
    // Reputation: verified reports earn trust; rejected ones lose it.
    const reporter = this.store.users.get(row.userId);
    if (reporter) {
      if (to === 'forwarded_to_lgu') reporter.reputation += 5;
      if (to === 'rejected' && actorId !== 'system') reporter.reputation -= 3;
    }
  }

  private addEvent(row: ReportRow, from: ReportStatus | null, to: ReportStatus, actorId: string, remark?: string) {
    this.store.reportEvents.push({ id: randomUUID(), reportId: row.id, from, to, actorId, remark, at: new Date() });
  }

  mine(userId: string): ReportSummary[] {
    return [...this.store.reports.values()]
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => this.summary(r));
  }

  /** Object-level authorization: only the reporter can see their report (blocks IDOR). */
  getOwned(userId: string, id: string): ReportRow {
    const r = this.store.reports.get(id);
    if (!r || r.userId !== userId) throw new AppError(404, 'report_not_found');
    return r;
  }

  get(id: string): ReportRow {
    const r = this.store.reports.get(id);
    if (!r) throw new AppError(404, 'report_not_found');
    return r;
  }

  async addEvidence(userId: string, id: string, file: { buffer: Buffer; mimetype: string; size: number }) {
    const row = this.getOwned(userId, id);
    if (row.evidence.length >= MAX_EVIDENCE_PER_REPORT) throw new AppError(409, 'evidence_limit');
    if (file.mimetype !== 'image/jpeg') throw new AppError(415, 'jpeg_only');
    let clean: Buffer;
    try {
      clean = stripJpegMetadata(file.buffer);
    } catch {
      throw new AppError(415, 'invalid_image');
    }
    const evidenceId = randomUUID();
    const dir = path.resolve(this.config.uploadDir, row.id);
    await mkdir(dir, { recursive: true });
    const filePath = path.join(dir, `${evidenceId}.jpg`);
    await writeFile(filePath, clean);
    row.evidence.push({ id: evidenceId, path: filePath, bytes: clean.length, at: new Date() });
    return { id: evidenceId, bytes: clean.length, metadataStripped: true };
  }

  history(reportId: string) {
    return this.store.reportEvents
      .filter((e) => e.reportId === reportId)
      .map((e) => ({ from: e.from, to: e.to, at: e.at.toISOString(), ...(e.remark ? { remark: e.remark } : {}) }));
  }

  summary(r: ReportRow): ReportSummary {
    return {
      id: r.id,
      clientUuid: r.clientUuid,
      type: r.type,
      cityId: r.cityId,
      vehicleNoMasked: r.vehicleNoMasked,
      fareCharged: r.fareCharged,
      fareOfficial: r.fareOfficial,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      history: this.history(r.id),
    };
  }

  /** Did the reporter prove a mobile number? Shown to moderators and the LGU, so they can weigh the report. */
  verifiedReporter(r: ReportRow): boolean {
    return Boolean(this.store.users.get(r.userId)?.phoneEnc);
  }

  /** Full vehicle number, only for moderators and the receiving LGU. */
  vehicleNo(r: ReportRow): string {
    return decrypt(this.config.piiKey, r.vehicleNoEnc);
  }
}
