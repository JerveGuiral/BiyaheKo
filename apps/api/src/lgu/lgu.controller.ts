import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, UseGuards } from '@nestjs/common';
import { lguDecisionSchema, type LguDecision } from '@biyaheko/shared-types';
import { AuthGuard, CurrentUser, Roles } from '../auth/guards.js';
import type { JwtClaims } from '../auth/auth.service.js';
import { AppError } from '../common/problem.filter.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ReportsService } from '../reports/reports.service.js';
import { MemoryStore, type ReportRow } from '../store/memory-store.js';

/** LGU officer endpoints (UC19, UC20). Every query is scoped to the officer's own LGU. */
@UseGuards(AuthGuard)
@Roles('lgu_officer')
@Controller('lgu')
export class LguController {
  constructor(
    private readonly reports: ReportsService,
    private readonly store: MemoryStore,
  ) {}

  private lguOf(user: JwtClaims): string {
    if (!user.lguId) throw new AppError(403, 'no_lgu_assigned');
    return user.lguId;
  }

  private scoped(user: JwtClaims): ReportRow[] {
    const lguId = this.lguOf(user);
    return [...this.store.reports.values()].filter(
      (r) => r.lguId === lguId && ['forwarded_to_lgu', 'action_taken', 'no_action'].includes(r.status),
    );
  }

  @Get('reports')
  list(@CurrentUser() user: JwtClaims) {
    return {
      reports: this.scoped(user).map((r) => ({
        ...this.reports.summary(r),
        // The LGU needs the vehicle number to act; it never receives the reporter's identity.
        vehicleNo: this.reports.vehicleNo(r),
        occurredAt: r.occurredAt.toISOString(),
        location: r.location,
        fromZoneId: r.fromZoneId,
        toZoneId: r.toZoneId,
        note: r.note,
        corroborations: r.corroborations,
        verifiedReporter: this.reports.verifiedReporter(r),
      })),
    };
  }

  @Patch('reports/:id')
  decide(
    @CurrentUser() user: JwtClaims,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(lguDecisionSchema)) body: LguDecision,
  ) {
    const row = this.reports.get(id);
    if (row.lguId !== this.lguOf(user)) throw new AppError(404, 'report_not_found');
    this.reports.transition(row, body.decision, user.sub, body.remark);
    return this.reports.summary(row);
  }

  /** Aggregates only: counts by status, by zone pair, and repeat vehicles (by count, not number). */
  @Get('stats')
  stats(@CurrentUser() user: JwtClaims) {
    const rows = this.scoped(user);
    const byStatus: Record<string, number> = {};
    const byZonePair: Record<string, number> = {};
    const byVehicle = new Map<string, number>();
    for (const r of rows) {
      byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
      const pair = `${r.fromZoneId ?? '?'}→${r.toZoneId ?? '?'}`;
      byZonePair[pair] = (byZonePair[pair] ?? 0) + 1 + r.corroborations;
      byVehicle.set(r.vehicleNoHash, (byVehicle.get(r.vehicleNoHash) ?? 0) + 1 + r.corroborations);
    }
    const decided = (byStatus.action_taken ?? 0) + (byStatus.no_action ?? 0);
    return {
      total: rows.length,
      byStatus,
      hotspots: Object.entries(byZonePair)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([pair, count]) => ({ pair, count })),
      repeatVehicles: [...byVehicle.values()].filter((n) => n >= 2).length,
      actionRate: decided ? (byStatus.action_taken ?? 0) / decided : null,
    };
  }
}
