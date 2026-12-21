import { Inject, Injectable } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { escapeLike, whereAll } from '../common/sql.js';
import { addDays } from '../common/time.js';
import { ServiceDatabaseService } from '../service-database/service-database.service.js';
import { userEmailSql, userNameSql } from '../service-database/service-queries.js';
import type { ServiceReportTargetType } from '../service-database/service-schema.js';
import {
  REPORT_REASONS_BY_CATEGORY,
  type ReportAction,
  type ReportFilter,
  type ReportNoActionReason,
  type ReportReason,
  type ReportSort,
  type ReportStatus,
} from './report-types.js';

type Transaction = Parameters<Parameters<ServiceDatabaseService['db']['transaction']>[0]>[0];

export interface ReportCaseRow {
  id: number;
  status: ReportStatus;
  targetType: ServiceReportTargetType;
  targetId: number;
  targetUserId: number | null;
  firstReportedAt: string;
  lastReportedAt: string;
  schoolName: string | null;
  rating: number | null;
  currentlyAttending: number | null;
  reviewImageKeys: string[] | string | null;
  petName: string | null;
  petAge: number | null;
  petBreed: string | null;
  petGender: 'MALE' | 'FEMALE' | null;
  petImage: string | null;
  content: string | null;
  writtenAt: string | null;
  expiresAt: string | null;
}

export interface ReportReasonGroupRow {
  caseId: number;
  reason: ReportReason;
  status: ReportStatus;
  handledHistoryId: number | null;
  count: number;
  lastReportId: number;
  lastReportedAt: string;
}

export interface ReportHistoryRow {
  id: number;
  caseId: number;
  kind: 'HANDLED' | 'REOPENED';
  previousStatus: ReportStatus;
  nextStatus: ReportStatus;
  action: ReportAction | null;
  violationReason: ReportReason | null;
  memo: string | null;
  noActionReason: ReportNoActionReason | null;
  handledByMemberId: number | null;
  reopenedReportId: number | null;
  notifiedReporterCount: number | null;
  authorNotified: number | null;
  createdAt: string;
}

export interface ReportEntryRow {
  id: number;
  reporterId: number | null;
  reporterName: string | null;
  reason: ReportReason;
  detail: string | null;
  status: ReportStatus;
  petName: string | null;
  petImage: string | null;
  createdAt: string;
}

export interface ReportTargetRow {
  reviewId: number | null;
  reviewDeletedAt: string | null;
  reviewRemovedByOperatorAt: string | null;
  reviewUpdatedAt: string | null;
  reviewRating: number | null;
  reviewContent: string | null;
  bubbleId: number | null;
  authorBubbleId: number | null;
  authorBubbleContent: string | null;
  authorBubbleCreatedAt: string | null;
  authorBubbleExpiresAt: string | null;
  petId: number | null;
  petRemovedAt: string | null;
  petName: string | null;
  petImage: string | null;
  petNameImageChangedAt: string | null;
  exposureEnabled: number | null;
  exposureHiddenByOperatorAt: string | null;
}

export interface ReportAuthorRow {
  name: string | null;
  email: string | null;
  reportedTargetCount: number;
}

export interface ReportListRows {
  total: number;
  cases: ReportCaseRow[];
  reasons: ReportReasonGroupRow[];
  histories: ReportHistoryRow[];
}

export interface ReportDetailRows {
  reportCase: ReportCaseRow;
  target: ReportTargetRow;
  reviewImageKeys: string[];
  reports: ReportEntryRow[];
  histories: ReportHistoryRow[];
  author: ReportAuthorRow | null;
}

const CASE_COLUMNS = sql`
  c.id, c.status, c.target_type AS targetType, c.target_id AS targetId, c.target_user_id AS targetUserId,
  c.first_reported_at AS firstReportedAt, c.last_reported_at AS lastReportedAt, c.snapshot_school_name AS schoolName, c.snapshot_rating AS rating,
  c.snapshot_currently_attending AS currentlyAttending, c.snapshot_review_image_keys AS reviewImageKeys,
  c.snapshot_pet_name AS petName, c.snapshot_pet_age AS petAge, c.snapshot_pet_breed AS petBreed,
  c.snapshot_pet_gender AS petGender, c.snapshot_pet_image AS petImage, c.snapshot_content AS content,
  c.snapshot_written_at AS writtenAt, c.snapshot_expires_at AS expiresAt
`;
const ORDER_BY: Record<ReportSort, SQL> = {
  LATEST: sql`ORDER BY c.last_reported_at DESC, c.id DESC`,
  OLDEST: sql`ORDER BY c.last_reported_at ASC, c.id DESC`,
};
const REVERSE_ORDER_BY: Record<ReportSort, SQL> = {
  LATEST: sql`ORDER BY c.last_reported_at ASC, c.id ASC`,
  OLDEST: sql`ORDER BY c.last_reported_at DESC, c.id ASC`,
};

const TARGET_ID_PREFIXES: Record<string, ServiceReportTargetType> = {
  r: 'REVIEW',
  b: 'NEIGHBOR_BUBBLE',
  d: 'NEIGHBOR_PROFILE',
};

@Injectable()
export class ReportReader {
  constructor(@Inject(ServiceDatabaseService) private readonly service: ServiceDatabaseService) {}

  list(filter: ReportFilter, page: number, size: number): Promise<ReportListRows> {
    return this.snapshot(async (tx) => {
      const where = whereOf(filter);
      const [counted] = await rowsOf<{ total: number }>(tx, sql`SELECT COUNT(*) AS total FROM report_case c ${where}`);
      const cases = await rowsOf<ReportCaseRow>(
        tx,
        sql`SELECT ${CASE_COLUMNS} FROM report_case c ${where} ${ORDER_BY[filter.sort]} LIMIT ${size} OFFSET ${(page - 1) * size}`
      );
      const idsOf = (isReview: boolean) =>
        cases.filter((row) => (row.targetType === 'REVIEW') === isReview).map((row) => row.id);
      return {
        total: Number(counted?.total ?? 0),
        cases,
        reasons: [
          ...(await this.reasonGroups(tx, true, idsOf(true))),
          ...(await this.reasonGroups(tx, false, idsOf(false))),
        ],
        histories: await this.histories(
          tx,
          cases.map((row) => row.id)
        ),
      };
    });
  }

  async counts(): Promise<Map<ReportStatus, number>> {
    const rows = await rowsOf<{ status: ReportStatus; total: number }>(
      this.service.db,
      sql`SELECT status, COUNT(*) AS total FROM report_case GROUP BY status`
    );
    return new Map(rows.map((row) => [row.status, Number(row.total)]));
  }

  adjacent(id: number, filter: ReportFilter): Promise<{ prevId: number | null; nextId: number | null } | undefined> {
    return this.snapshot(async (tx) => {
      const [current] = await rowsOf<{ lastReportedAt: string }>(
        tx,
        sql`SELECT last_reported_at AS lastReportedAt FROM report_case WHERE id = ${id}`
      );
      if (!current) return undefined;
      const at = current.lastReportedAt;
      const isLatest = filter.sort === 'LATEST';
      const earlier = isLatest ? sql`c.last_reported_at > ${at}` : sql`c.last_reported_at < ${at}`;
      const later = isLatest ? sql`c.last_reported_at < ${at}` : sql`c.last_reported_at > ${at}`;
      const before = sql`(${earlier} OR (c.last_reported_at = ${at} AND c.id > ${id}))`;
      const after = sql`(${later} OR (c.last_reported_at = ${at} AND c.id < ${id}))`;
      const [prev] = await rowsOf<{ id: number }>(
        tx,
        sql`SELECT c.id FROM report_case c ${whereOf(filter, before)} ${REVERSE_ORDER_BY[filter.sort]} LIMIT 1`
      );
      const [next] = await rowsOf<{ id: number }>(
        tx,
        sql`SELECT c.id FROM report_case c ${whereOf(filter, after)} ${ORDER_BY[filter.sort]} LIMIT 1`
      );
      return { prevId: prev?.id ?? null, nextId: next?.id ?? null };
    });
  }

  get(id: number): Promise<ReportDetailRows | undefined> {
    return this.snapshot(async (tx) => {
      const [reportCase] = await rowsOf<ReportCaseRow>(
        tx,
        sql`SELECT ${CASE_COLUMNS} FROM report_case c WHERE c.id = ${id}`
      );
      if (!reportCase) return undefined;
      const [target] = await rowsOf<ReportTargetRow>(
        tx,
        sql`
          SELECT r.id AS reviewId, r.deleted_at AS reviewDeletedAt,
                 r.removed_by_operator_at AS reviewRemovedByOperatorAt, r.updated_at AS reviewUpdatedAt,
                 r.rating AS reviewRating, r.content AS reviewContent,
                 b.id AS bubbleId, ab.id AS authorBubbleId, ab.content AS authorBubbleContent,
                 ab.created_at AS authorBubbleCreatedAt, ab.expires_at AS authorBubbleExpiresAt, p.id AS petId, p.removed_at AS petRemovedAt, p.name AS petName,
                 p.profile_image AS petImage, p.name_image_changed_at AS petNameImageChangedAt,
                 e.enabled AS exposureEnabled, e.hidden_by_operator_at AS exposureHiddenByOperatorAt
          FROM report_case c
          LEFT JOIN kindergarten_app_review r ON c.target_type = 'REVIEW' AND r.id = c.target_id
          LEFT JOIN neighbor_bubble b ON c.target_type = 'NEIGHBOR_BUBBLE' AND b.id = c.target_id
          LEFT JOIN neighbor_bubble ab ON c.target_type = 'NEIGHBOR_BUBBLE' AND ab.user_id = c.target_user_id
          LEFT JOIN pet p ON c.target_type = 'NEIGHBOR_PROFILE' AND p.id = c.target_id
          LEFT JOIN neighbor_exposure e ON c.target_type <> 'REVIEW' AND e.user_id = c.target_user_id
          WHERE c.id = ${id}
        `
      );
      const reviewImages =
        target?.reviewId == null
          ? []
          : await rowsOf<{ s3Key: string }>(
              tx,
              sql`SELECT s3_key AS s3Key FROM kindergarten_app_review_image
                  WHERE review_id = ${target.reviewId} ORDER BY display_order, id`
            );
      return {
        reportCase,
        target: target!,
        reviewImageKeys: reviewImages.map((image) => image.s3Key),
        reports: await this.reports(tx, reportCase),
        histories: await this.histories(tx, [id]),
        author: reportCase.targetUserId === null ? null : await this.author(tx, reportCase.targetUserId),
      };
    });
  }

  private snapshot<T>(run: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.service.db.transaction(run, { isolationLevel: 'repeatable read', accessMode: 'read only' });
  }

  private reasonGroups(tx: Transaction, isReview: boolean, caseIds: number[]): Promise<ReportReasonGroupRow[]> {
    if (caseIds.length === 0) return Promise.resolve([]);
    const { table, reason } = reportTable(isReview);
    return rowsOf<ReportReasonGroupRow>(
      tx,
      sql`
        SELECT x.case_id AS caseId, x.${reason} AS reason, x.status, x.handled_history_id AS handledHistoryId,
               COUNT(*) AS count, MAX(x.id) AS lastReportId, MAX(x.created_at) AS lastReportedAt
        FROM ${table} x
        WHERE x.case_id IN ${caseIds}
        GROUP BY x.case_id, x.${reason}, x.status, x.handled_history_id
      `
    );
  }

  private histories(tx: Transaction, caseIds: number[]): Promise<ReportHistoryRow[]> {
    if (caseIds.length === 0) return Promise.resolve([]);
    return rowsOf<ReportHistoryRow>(
      tx,
      sql`
        SELECT id, case_id AS caseId, kind, previous_status AS previousStatus, next_status AS nextStatus, action,
               violation_reason AS violationReason, memo, no_action_reason AS noActionReason,
               handled_by_member_id AS handledByMemberId,
               reopened_report_id AS reopenedReportId, notified_reporter_count AS notifiedReporterCount,
               author_notified AS authorNotified, created_at AS createdAt
        FROM report_case_history
        WHERE case_id IN ${caseIds}
        ORDER BY created_at DESC, id DESC
      `
    );
  }

  private reports(tx: Transaction, reportCase: ReportCaseRow): Promise<ReportEntryRow[]> {
    const isReview = reportCase.targetType === 'REVIEW';
    const { table, reason, reporter } = reportTable(isReview);
    return rowsOf<ReportEntryRow>(
      tx,
      sql`
        SELECT x.id, \`user\`.id AS reporterId, ${userNameSql()} AS reporterName, x.${reason} AS reason, x.detail,
               x.status, ${isReview ? sql`NULL` : sql`x.snapshot_pet_name`} AS petName,
               ${isReview ? sql`NULL` : sql`x.snapshot_pet_image`} AS petImage, x.created_at AS createdAt
        FROM ${table} x
        LEFT JOIN \`user\` ON \`user\`.id = x.${reporter} AND \`user\`.status = 'ACTIVE'
        WHERE x.case_id = ${reportCase.id}
        ORDER BY x.created_at DESC, x.id DESC
      `
    );
  }

  private async author(tx: Transaction, userId: number): Promise<ReportAuthorRow | null> {
    const [row] = await rowsOf<ReportAuthorRow>(
      tx,
      sql`
        SELECT ${userNameSql()} AS name, ${userEmailSql()} AS email,
               (SELECT COUNT(*) FROM report_case c WHERE c.target_user_id = \`user\`.id) AS reportedTargetCount
        FROM \`user\`
        WHERE \`user\`.id = ${userId} AND \`user\`.status = 'ACTIVE'
      `
    );
    return row ?? null;
  }
}

async function rowsOf<T>(db: Pick<ServiceDatabaseService['db'], 'execute'>, query: SQL): Promise<T[]> {
  const [rows] = (await db.execute(query)) as unknown as [T[]];
  return rows;
}

function reportTable(isReview: boolean): { table: SQL; reason: SQL; reporter: SQL } {
  return isReview
    ? { table: sql`kindergarten_app_review_report`, reason: sql`reason`, reporter: sql`reporter_id` }
    : { table: sql`neighbor_report`, reason: sql`reason_code`, reporter: sql`reporter_user_id` };
}

function whereOf(filter: ReportFilter, ...extra: SQL[]): SQL {
  const conditions = [...extra];
  if (filter.status) conditions.push(sql`c.status = ${filter.status}`);
  if (filter.targetType) conditions.push(sql`c.target_type = ${filter.targetType}`);
  if (filter.reasonCategory) {
    const reasons = REPORT_REASONS_BY_CATEGORY[filter.reasonCategory];
    conditions.push(anyReport(({ reason }) => sql`x.${reason} IN ${[...reasons]}`));
  }
  if (filter.from || filter.to) {
    const period: SQL[] = [];
    if (filter.from) period.push(sql`x.created_at >= ${`${filter.from} 00:00:00`}`);
    if (filter.to) period.push(sql`x.created_at < ${`${addDays(filter.to, 1)} 00:00:00`}`);
    conditions.push(anyReport(() => sql.join(period, sql` AND `)));
  }
  if (filter.keyword) conditions.push(keywordCondition(filter.keyword.toLowerCase()));
  return whereAll(conditions);
}

function anyReport(condition: (columns: ReturnType<typeof reportTable>) => SQL): SQL {
  const exists = (isReview: boolean) => {
    const columns = reportTable(isReview);
    return sql`EXISTS (SELECT 1 FROM ${columns.table} x WHERE x.case_id = c.id AND ${condition(columns)})`;
  };
  return sql`((c.target_type = 'REVIEW' AND ${exists(true)}) OR (c.target_type <> 'REVIEW' AND ${exists(false)}))`;
}

function keywordCondition(keyword: string): SQL {
  const pattern = `%${escapeLike(keyword)}%`;
  const userMatches = sql`\`user\`.status = 'ACTIVE' AND (LOWER(${userNameSql()}) LIKE ${pattern} OR LOWER(${userEmailSql()}) LIKE ${pattern})`;
  const matches = [
    sql`LOWER(c.snapshot_content) LIKE ${pattern}`,
    sql`LOWER(c.snapshot_pet_name) LIKE ${pattern}`,
    sql`EXISTS (SELECT 1 FROM \`user\` WHERE \`user\`.id = c.target_user_id AND ${userMatches})`,
  ];
  const [, prefix, digits] = /^(#|[rbd]-)?(\d+)$/.exec(keyword) ?? [];
  if (digits) {
    const number = `%${digits}%`;
    if (!prefix || prefix === '#') matches.push(sql`CAST(c.id AS CHAR) LIKE ${number}`);
    if (!prefix) matches.push(sql`CAST(c.target_id AS CHAR) LIKE ${number}`);
    else if (prefix !== '#') {
      matches.push(
        sql`(c.target_type = ${TARGET_ID_PREFIXES[prefix[0]!]} AND CAST(c.target_id AS CHAR) LIKE ${number})`
      );
    }
  }
  return sql`(${sql.join(matches, sql` OR `)})`;
}
