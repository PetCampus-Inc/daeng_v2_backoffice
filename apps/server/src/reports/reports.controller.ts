import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { CurrentMember, Roles } from '../auth/decorators.js';
import { idPipe } from '../common/id-pipe.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { MemberRow } from '../database/schema.js';
import { handleReportSchema, reportFilterSchema, reportListSchema, type HandleReportInput } from './report.schemas.js';
import { ReportsService } from './reports.service.js';

@Roles('SUPER_ADMIN', 'OPERATOR')
@Controller('reports')
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reports: ReportsService) {}

  @Get()
  list(@Query(new ZodValidationPipe(reportListSchema)) query: z.infer<typeof reportListSchema>) {
    const { page, size, ...filter } = query;
    return this.reports.list(filter, page, size);
  }

  @Get('counts')
  counts() {
    return this.reports.counts();
  }

  @Get(':id')
  detail(@Param('id', idPipe) id: number) {
    return this.reports.detail(id);
  }

  @Get(':id/adjacent')
  adjacent(
    @Param('id', idPipe) id: number,
    @Query(new ZodValidationPipe(reportFilterSchema)) filter: z.infer<typeof reportFilterSchema>
  ) {
    return this.reports.adjacent(id, filter);
  }

  @Post(':id/actions')
  @HttpCode(200)
  handle(
    @CurrentMember() actor: MemberRow,
    @Param('id', idPipe) id: number,
    @Body(new ZodValidationPipe(handleReportSchema)) input: HandleReportInput
  ) {
    return this.reports.handle(actor, id, input);
  }
}
