import { Inject, Injectable, Logger } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { recordChangeBestEffort } from '../change-log/record-best-effort.js';
import { ApiException, ValidationFailedException } from '../common/api-error.js';
import { retry } from '../common/retry.js';
import { kstToIso } from '../common/time.js';
import { DatabaseService } from '../database/database.service.js';
import { isTransientDatabaseError } from '../database/errors.js';
import { members, type MemberJobRole, type MemberRow } from '../database/schema.js';
import { INQUIRY_IMAGE_BASE_URL } from '../inquiries/inquiries.config.js';
import { JavaApiClient } from '../java-api/java-api.client.js';
import {
  ReportReader,
  type ReportCaseRow,
  type ReportDetailRows,
  type ReportHistoryRow,
  type ReportListRows,
  type ReportReasonGroupRow,
} from './report-reader.js';
import {
  availableActionsOf,
  isModifiedAfterReport,
  modifiedAtOf,
  replacementBubbleAt,
  targetStateOf,
} from './report-target.js';
import type { ReportAction, ReportFilter, ReportReason } from './report-types.js';
import type { HandleReportInput } from './report.schemas.js';

const notFound = () => new ApiException(404, 'REPORT_NOT_FOUND', '신고를 찾을 수 없습니다.');

const JAVA_ERRORS: Record<string, () => ApiException> = {
  'REPORT-404-1': notFound,
  'REPORT-400-1': () =>
    new ValidationFailedException([{ field: 'action', reason: '대상 유형에 맞는 조치와 위반 사유를 골라 주세요.' }]),
  'REPORT-409-1': () =>
    new ApiException(409, 'REPORT_ALREADY_HANDLED', '이미 처리된 신고입니다. 최신 내용을 확인해 주세요.'),
  'REPORT-409-2': () =>
    new ApiException(
      409,
      'REPORT_ACTION_UNAVAILABLE',
      '대상의 상태가 바뀌어 고를 수 없는 조치입니다. 최신 내용을 확인해 주세요.'
    ),
};

const CHANGE_ACTIONS = {
  DELETE_REVIEW: 'REPORT_REVIEW_DELETED',
  DELETE_BUBBLE: 'REPORT_BUBBLE_DELETED',
  REMOVE_PHOTO: 'REPORT_PHOTO_REMOVED',
  HIDE_PROFILE: 'REPORT_PROFILE_HIDDEN',
  NO_ACTION: 'REPORT_NO_ACTION',
} as const satisfies Record<ReportAction, string>;

const READ_RETRY = { delaysMs: [100, 300], shouldRetry: isTransientDatabaseError } as const;

export interface ReportHandler {
  id: number;
  displayName: string;
  jobRole: MemberJobRole;
}

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(ReportReader) private readonly reader: ReportReader,
    @Inject(JavaApiClient) private readonly java: JavaApiClient,
    @Inject(INQUIRY_IMAGE_BASE_URL) private readonly imageBaseUrl: string
  ) {}

  async list(filter: ReportFilter, page: number, size: number) {
    const rows = await this.reader.list(filter, page, size);
    const handlers = await this.handlersOf(rows.histories);
    return {
      items: rows.cases.map((row) => toSummary(row, rows, handlers)),
      page,
      size,
      totalItems: rows.total,
      totalPages: Math.ceil(rows.total / size),
    };
  }

  async counts() {
    const counts = await this.reader.counts();
    const received = counts.get('RECEIVED') ?? 0;
    const actionTaken = counts.get('ACTION_TAKEN') ?? 0;
    const noAction = counts.get('NO_ACTION') ?? 0;
    return { received, actionTaken, noAction, total: received + actionTaken + noAction };
  }

  async adjacent(id: number, filter: ReportFilter) {
    const result = await this.reader.adjacent(id, filter);
    if (!result) throw notFound();
    return result;
  }

  async detail(id: number) {
    const rows = await this.reader.get(id);
    if (!rows) throw notFound();
    const { reportCase, reports, histories, author } = rows;
    const handlers = await this.handlersOf(histories);
    const targetState = targetStateOf(rows, new Date());
    const pending = reports.filter((report) => report.status === 'RECEIVED');
    const lastHandled = histories.find((history) => history.kind === 'HANDLED');
    const reporterNames = new Map(reports.map((report) => [report.id, report.reporterName]));
    return {
      id: reportCase.id,
      status: reportCase.status,
      targetType: reportCase.targetType,
      targetId: reportCase.targetId,
      targetName: targetNameOf(reportCase),
      targetState,
      hiddenReporterCount: targetState === 'HIDDEN_FROM_REPORTERS' ? countReporters(reports) : 0,
      snapshot: this.snapshotOf(reportCase),
      current: this.currentOf(rows),
      modifiedAt: modifiedAtOf(rows),
      isModifiedAfterReport: isModifiedAfterReport(rows, targetState),
      reports: reports.map((report) => ({
        id: report.id,
        reporterName: report.reporterName,
        reason: report.reason,
        detail: report.detail?.trim() ? report.detail : null,
        reportedAt: kstToIso(report.createdAt),
        status: report.status,
      })),
      reasonCounts: rankReasons(
        reports.map((report) => ({
          reason: report.reason,
          count: 1,
          lastReportedAt: report.createdAt,
          lastReportId: report.id,
        }))
      ).map(({ reason, count }) => ({ reason, count })),
      histories: histories.map((history) =>
        history.kind === 'HANDLED'
          ? {
              type: 'HANDLED' as const,
              occurredAt: kstToIso(history.createdAt),
              handler: requireHandler(handlers, history),
              action: history.action!,
              noActionReason: history.noActionReason,
              memo: history.memo,
            }
          : {
              type: 'REOPENED' as const,
              occurredAt: kstToIso(history.createdAt),
              previousStatus: history.previousStatus,
              reporterName:
                history.reopenedReportId === null ? null : (reporterNames.get(history.reopenedReportId) ?? null),
            }
      ),
      availableActions: availableActionsOf(rows, targetState),
      pendingReportCount: pending.length,
      notifiableReporterCount: countReporters(pending),
      result:
        reportCase.status === 'RECEIVED' || !lastHandled
          ? null
          : {
              action: lastHandled.action!,
              violationReason: lastHandled.violationReason,
              noActionReason: lastHandled.noActionReason,
              memo: lastHandled.memo,
              handler: requireHandler(handlers, lastHandled),
              handledAt: kstToIso(lastHandled.createdAt),
              notifiedReporterCount: lastHandled.notifiedReporterCount ?? 0,
              isAuthorNotified: Boolean(lastHandled.authorNotified),
            },
      author: author && {
        name: author.name ?? '',
        email: author.email ?? '',
        reportedTargetCount: Number(author.reportedTargetCount),
      },
    };
  }

  async handle(actor: MemberRow, id: number, input: HandleReportInput) {
    await this.java.requestJava(
      'POST',
      `/api/v0/platform-admin/reports/${id}/actions`,
      { memberId: actor.id, ...input },
      JAVA_ERRORS
    );
    await recordChangeBestEffort(this.database, this.logger, {
      actor,
      target: { type: 'REPORT', id, label: `신고 #${id}` },
      action: CHANGE_ACTIONS[input.action],
    });
    return retry(() => this.detail(id), READ_RETRY);
  }

  private snapshotOf(row: ReportCaseRow) {
    switch (row.targetType) {
      case 'REVIEW':
        return {
          type: row.targetType,
          schoolName: row.schoolName ?? '',
          rating: row.rating,
          content: row.content ?? '',
          writtenAt: isoOrNull(row.writtenAt),
          isCurrentlyAttending: row.currentlyAttending === null ? null : Boolean(row.currentlyAttending),
          imageUrls: imageKeysOf(row).map((key) => this.imageUrl(key)),
        };
      case 'NEIGHBOR_BUBBLE':
        return {
          type: row.targetType,
          petName: row.petName ?? '',
          petAge: row.petAge,
          petImageUrl: this.imageUrl(row.petImage),
          content: row.content ?? '',
          writtenAt: isoOrNull(row.writtenAt),
          expiresAt: isoOrNull(row.expiresAt),
        };
      case 'NEIGHBOR_PROFILE':
        return {
          type: row.targetType,
          petName: row.petName ?? '',
          petAge: row.petAge,
          petBreed: row.petBreed,
          petGender: row.petGender,
          petImageUrl: this.imageUrl(row.petImage),
        };
    }
  }

  private currentOf(rows: ReportDetailRows) {
    const { reportCase, target, reviewImageKeys } = rows;
    if (reportCase.targetType === 'REVIEW' && target.reviewId !== null && target.reviewDeletedAt === null) {
      return {
        type: reportCase.targetType,
        rating: target.reviewRating!,
        content: target.reviewContent ?? '',
        imageUrls: reviewImageKeys.map((key) => this.imageUrl(key)),
      };
    }
    if (reportCase.targetType === 'NEIGHBOR_PROFILE' && target.petId !== null && target.petRemovedAt === null) {
      return {
        type: reportCase.targetType,
        petName: target.petName ?? '',
        petImageUrl: this.imageUrl(target.petImage),
      };
    }
    const isSameOrReplacement =
      target.authorBubbleId !== null &&
      (target.authorBubbleId === reportCase.targetId || replacementBubbleAt(rows) !== null);
    if (reportCase.targetType === 'NEIGHBOR_BUBBLE' && isSameOrReplacement) {
      return {
        type: reportCase.targetType,
        content: target.authorBubbleContent ?? '',
        writtenAt: kstToIso(target.authorBubbleCreatedAt!),
        expiresAt: kstToIso(target.authorBubbleExpiresAt!),
      };
    }
    return null;
  }

  private imageUrl(key: string | null): string | null {
    if (!key?.trim()) return null;
    return /^https?:\/\//.test(key) ? key : `${this.imageBaseUrl}/${key.replace(/^\/+/, '')}`;
  }

  private async handlersOf(histories: ReportHistoryRow[]): Promise<Map<number, ReportHandler>> {
    const ids = [...new Set(histories.flatMap(({ handledByMemberId: id }) => (id === null ? [] : [id])))];
    if (ids.length === 0) return new Map();
    const rows = await this.database.db.select().from(members).where(inArray(members.id, ids));
    return new Map(
      rows.flatMap(({ id, displayName, jobRole }) =>
        displayName === null || jobRole === null ? [] : [[id, { id, displayName, jobRole }] as const]
      )
    );
  }
}

type ReasonCount = Pick<ReportReasonGroupRow, 'reason' | 'count' | 'lastReportedAt' | 'lastReportId'>;

function rankReasons(groups: ReasonCount[]): ReasonCount[] {
  const byReason = new Map<ReportReason, ReasonCount>();
  for (const group of groups) {
    const merged = byReason.get(group.reason);
    const latest = !merged || compareLatest(group, merged) < 0 ? group : merged;
    byReason.set(group.reason, {
      reason: group.reason,
      count: Number(group.count) + (merged?.count ?? 0),
      lastReportedAt: latest.lastReportedAt,
      lastReportId: latest.lastReportId,
    });
  }
  return [...byReason.values()].sort((a, b) => b.count - a.count || compareLatest(a, b));
}

function compareLatest(a: ReasonCount, b: ReasonCount): number {
  if (a.lastReportedAt !== b.lastReportedAt) return a.lastReportedAt > b.lastReportedAt ? -1 : 1;
  return b.lastReportId - a.lastReportId;
}

function toSummary(row: ReportCaseRow, rows: ReportListRows, handlers: Map<number, ReportHandler>) {
  const isReceived = row.status === 'RECEIVED';
  const lastHandled = rows.histories.find((history) => history.caseId === row.id && history.kind === 'HANDLED');
  const groups = rows.reasons.filter((group) => group.caseId === row.id);
  const counted = groups.filter((group) =>
    isReceived || !lastHandled ? group.status === row.status : group.handledHistoryId === lastHandled.id
  );
  const reasons = rankReasons(counted.length > 0 ? counted : groups);
  return {
    id: row.id,
    status: row.status,
    targetType: row.targetType,
    targetId: row.targetId,
    targetName: targetNameOf(row),
    summary: summaryOf(row),
    mainReason: reasons[0]?.reason ?? 'OTHER',
    reportCount: reasons.reduce((sum, { count }) => sum + count, 0),
    handler: isReceived || !lastHandled ? null : (handlers.get(lastHandled.handledByMemberId ?? 0) ?? null),
    lastReportedAt: kstToIso(row.lastReportedAt),
  };
}

function summaryOf(row: ReportCaseRow): string {
  if (row.targetType === 'NEIGHBOR_PROFILE') {
    return row.petAge === null ? (row.petName ?? '') : `${row.petName ?? ''} · ${row.petAge}살`;
  }
  const content = row.content?.trim() ?? '';
  return row.targetType === 'REVIEW' ? content.split(/\r?\n/, 1)[0]!.trim() : content;
}

function targetNameOf(row: ReportCaseRow): string {
  return (row.targetType === 'REVIEW' ? row.schoolName : row.petName) ?? '';
}

function imageKeysOf({ reviewImageKeys: keys }: ReportCaseRow): string[] {
  return typeof keys === 'string' ? (JSON.parse(keys) as string[]) : (keys ?? []);
}

function isoOrNull(value: string | null): string | null {
  return value === null ? null : kstToIso(value);
}

function countReporters(reports: Array<{ reporterId: number | null }>): number {
  return new Set(reports.flatMap(({ reporterId }) => (reporterId === null ? [] : [reporterId]))).size;
}

function requireHandler(handlers: Map<number, ReportHandler>, history: ReportHistoryRow): ReportHandler {
  const handler = handlers.get(history.handledByMemberId ?? 0);
  if (!handler) throw new Error(`Report handler profile is unavailable: history ${history.id}`);
  return handler;
}
