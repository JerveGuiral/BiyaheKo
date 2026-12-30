import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  moderationDecisionSchema,
  REPORT_STATUSES,
  type ModerationDecision,
} from '@biyaheko/shared-types';
import { z } from 'zod';
import { AuthGuard, CurrentUser, Roles } from '../auth/guards.js';
import type { JwtClaims } from '../auth/auth.service.js';
import { AppError } from '../common/problem.filter.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ReportsService } from '../reports/reports.service.js';
import { MemoryStore } from '../store/memory-store.js';

const queueQuery = z.object({ status: z.enum(REPORT_STATUSES).default('in_review') });
const correctionDecision = z.object({ decision: z.enum(['accepted', 'rejected']), remark: z.string().max(500).optional() });

/** Moderator review queue (UC17). Moderators see vehicle numbers, never reporter phone numbers. */
@UseGuards(AuthGuard)
@Roles('moderator')
@Controller('admin/moderation')
export class AdminController {
  constructor(
    private readonly reports: ReportsService,
    private readonly store: MemoryStore,
  ) {}

  @Get('reports')
  queue(@Query(new ZodPipe(queueQuery)) q: z.infer<typeof queueQuery>) {
    const rows = [...this.store.reports.values()]
      .filter((r) => r.status === q.status)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    return {
      reports: rows.map((r) => ({
        ...this.reports.summary(r),
        vehicleNo: this.reports.vehicleNo(r),
        lguId: r.lguId,
        note: r.note,
        corroborations: r.corroborations,
        evidenceCount: r.evidence.length,
        verifiedReporter: this.reports.verifiedReporter(r),
        reporterReputation: this.store.users.get(r.userId)?.reputation ?? 0,
      })),
    };
  }

  @Patch('reports/:id')
  decide(
    @CurrentUser() user: JwtClaims,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(moderationDecisionSchema)) body: ModerationDecision,
  ) {
    const row = this.reports.get(id);
    this.reports.transition(row, body.decision === 'forward' ? 'forwarded_to_lgu' : 'rejected', user.sub, body.remark);
    return this.reports.summary(row);
  }

  @Get('corrections')
  corrections() {
    return {
      corrections: [...this.store.corrections.values()]
        .filter((c) => c.status === 'open')
        .map(({ userId: _userId, ...c }) => c),
    };
  }

  @Patch('corrections/:id')
  decideCorrection(
    @CurrentUser() user: JwtClaims,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(correctionDecision)) body: z.infer<typeof correctionDecision>,
  ) {
    const c = this.store.corrections.get(id);
    if (!c) throw new AppError(404, 'correction_not_found');
    if (c.status !== 'open') throw new AppError(409, 'correction_already_decided');
    c.status = body.decision;
    this.store.audit.push({ id: randomUUID(), actorId: user.sub, action: `correction.${body.decision}`, target: id, at: new Date() });
    const author = this.store.users.get(c.userId);
    if (author && body.decision === 'accepted') author.reputation += 3;
    return { id, status: c.status };
  }

  @Roles('admin')
  @Get('audit')
  audit() {
    return { entries: this.store.audit.slice(-200).reverse() };
  }
}
