import { z } from 'zod';
import { SERVICE_REPORT_TARGET_TYPES } from '../service-database/service-schema.js';
import {
  REPORT_ACTIONS,
  REPORT_REASON_CATEGORIES,
  REPORT_REASONS,
  REPORT_SORTS,
  REPORT_STATUSES,
} from './report-types.js';

const filterShape = {
  keyword: z
    .string()
    .trim()
    .max(100)
    .transform((value) => (value === '' ? undefined : value))
    .optional(),
  status: z.enum(REPORT_STATUSES).optional(),
  targetType: z.enum(SERVICE_REPORT_TARGET_TYPES).optional(),
  reasonCategory: z.enum(REPORT_REASON_CATEGORIES).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sort: z.enum(REPORT_SORTS).default('LATEST'),
};

const isPeriodValid = ({ from, to }: { from?: string; to?: string }) => !from || !to || from <= to;
const PERIOD_ERROR = { message: '시작일은 종료일보다 늦을 수 없습니다.', path: ['from'] };

export const reportFilterSchema = z.object(filterShape).refine(isPeriodValid, PERIOD_ERROR);
export const reportListSchema = z
  .object({
    ...filterShape,
    page: z.coerce.number().int().min(1).default(1),
    size: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(isPeriodValid, PERIOD_ERROR);

export const handleReportSchema = z
  .object({
    action: z.enum(REPORT_ACTIONS),
    violationReason: z.enum(REPORT_REASONS).nullable(),
    memo: z
      .string()
      .max(500)
      .transform((value) => (value.trim() === '' ? null : value))
      .nullable(),
  })
  .refine(({ action, violationReason }) => (action === 'NO_ACTION') === (violationReason === null), {
    message: '조치 없음이면 위반 사유를 비우고, 그 밖에는 위반 사유를 골라 주세요.',
    path: ['violationReason'],
  });

export type HandleReportInput = z.infer<typeof handleReportSchema>;
