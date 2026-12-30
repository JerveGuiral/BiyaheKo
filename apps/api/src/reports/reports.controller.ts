import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { createReportSchema, type CreateReport } from '@biyaheko/shared-types';
import type { Response } from 'express';
import { AuthGuard, CurrentUser } from '../auth/guards.js';
import type { JwtClaims } from '../auth/auth.service.js';
import { AppError } from '../common/problem.filter.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ReportsService } from './reports.service.js';

@UseGuards(AuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  create(
    @CurrentUser() user: JwtClaims,
    @Body(new ZodPipe(createReportSchema)) body: CreateReport,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { report, created } = this.reports.create(user.sub, body);
    // 201 for a new report, 200 when the offline queue re-sent one we already have.
    res.status(created ? 201 : 200);
    return report;
  }

  @Get('mine')
  mine(@CurrentUser() user: JwtClaims) {
    return { reports: this.reports.mine(user.sub) };
  }

  @Get(':id')
  one(@CurrentUser() user: JwtClaims, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.reports.summary(this.reports.getOwned(user.sub, id));
  }

  /** Photo of the plate / body number. JPEG only, 5 MB max, metadata stripped on arrival. */
  @Post(':id/evidence')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  evidence(
    @CurrentUser() user: JwtClaims,
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) throw new AppError(400, 'photo_required');
    return this.reports.addEvidence(user.sub, id, file);
  }
}
