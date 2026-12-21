import { kstToIso } from '../common/time.js';
import type { ReportDetailRows } from './report-reader.js';
import type { ReportAction, ReportNoActionReason, ReportTargetState } from './report-types.js';

export function targetStateOf(rows: ReportDetailRows, now: Date): ReportTargetState {
  const { reportCase, target, histories, reports, author } = rows;
  const isHiddenByOperator = target.exposureHiddenByOperatorAt !== null && !target.exposureEnabled;
  switch (reportCase.targetType) {
    case 'REVIEW':
      if (target.reviewRemovedByOperatorAt !== null) return 'REMOVED_BY_OPERATOR';
      return target.reviewId === null || target.reviewDeletedAt !== null ? 'DELETED_BY_AUTHOR' : 'VISIBLE';
    case 'NEIGHBOR_BUBBLE':
      if (histories.some((history) => history.action === 'DELETE_BUBBLE')) return 'REMOVED_BY_OPERATOR';
      if (reportCase.expiresAt === null || new Date(kstToIso(reportCase.expiresAt)) <= now) return 'EXPIRED';
      if (target.bubbleId === null || author === null) return 'DELETED_BY_AUTHOR';
      if (isHiddenByOperator) return 'REMOVED_BY_OPERATOR';
      return target.exposureEnabled ? 'VISIBLE' : 'EXPOSURE_OFF';
    case 'NEIGHBOR_PROFILE':
      if (isHiddenByOperator) return 'REMOVED_BY_OPERATOR';
      if (target.petId === null || target.petRemovedAt !== null || author === null) return 'DELETED_BY_AUTHOR';
      if (!target.exposureEnabled) return 'EXPOSURE_OFF';
      return reports.some((report) => report.reporterId !== null) ? 'HIDDEN_FROM_REPORTERS' : 'VISIBLE';
  }
}

export function noActionReasonOf(rows: ReportDetailRows, state: ReportTargetState): ReportNoActionReason {
  const roundStart = roundStartOf(rows);
  const isAfterRoundStart = (changedAt: string | null) =>
    changedAt !== null && roundStart !== null && timeOf(changedAt) > roundStart;
  if (isAfterRoundStart(replacementBubbleAt(rows))) return 'MODIFIED_AFTER_REPORT';
  if (state !== 'VISIBLE' && state !== 'HIDDEN_FROM_REPORTERS') return 'TARGET_GONE';
  return isAfterRoundStart(lastChangeOf(rows)) ? 'MODIFIED_AFTER_REPORT' : 'NOT_VIOLATION';
}

export function isModifiedAfterReport(rows: ReportDetailRows, state: ReportTargetState): boolean {
  return rows.reportCase.status === 'RECEIVED' && noActionReasonOf(rows, state) === 'MODIFIED_AFTER_REPORT';
}

export function modifiedAtOf(rows: ReportDetailRows): string | null {
  const changedAt = lastChangeOf(rows);
  if (changedAt === null || timeOf(changedAt) <= timeOf(rows.reportCase.firstReportedAt)) return null;
  return kstToIso(changedAt);
}

export function replacementBubbleAt({ reportCase, target }: ReportDetailRows): string | null {
  if (reportCase.targetType !== 'NEIGHBOR_BUBBLE' || target.bubbleId !== null || reportCase.expiresAt === null) {
    return null;
  }
  if (target.authorBubbleId === null || target.authorBubbleCreatedAt === null) return null;
  return timeOf(target.authorBubbleCreatedAt) < timeOf(reportCase.expiresAt) ? target.authorBubbleCreatedAt : null;
}

function lastChangeOf(rows: ReportDetailRows): string | null {
  const { reportCase, target } = rows;
  switch (reportCase.targetType) {
    case 'REVIEW':
      return target.reviewId !== null && target.reviewDeletedAt === null ? target.reviewUpdatedAt : null;
    case 'NEIGHBOR_PROFILE':
      return target.petId !== null && target.petRemovedAt === null ? target.petNameImageChangedAt : null;
    case 'NEIGHBOR_BUBBLE':
      return replacementBubbleAt(rows);
  }
}

function roundStartOf({ reports }: ReportDetailRows): number | null {
  const pending = reports.filter((report) => report.status === 'RECEIVED');
  return pending.length === 0 ? null : Math.min(...pending.map((report) => timeOf(report.createdAt)));
}

export function availableActionsOf(rows: ReportDetailRows, state: ReportTargetState): ReportAction[] {
  const { reportCase, target, reports } = rows;
  if (reportCase.status !== 'RECEIVED') return [];
  if (state !== 'VISIBLE' && state !== 'HIDDEN_FROM_REPORTERS') return ['NO_ACTION'];
  if (reportCase.targetType !== 'REVIEW' && isModifiedAfterReport(rows, state)) return ['NO_ACTION'];
  switch (reportCase.targetType) {
    case 'REVIEW':
      return ['DELETE_REVIEW', 'NO_ACTION'];
    case 'NEIGHBOR_BUBBLE':
      return ['DELETE_BUBBLE', 'NO_ACTION'];
    case 'NEIGHBOR_PROFILE': {
      const isReportedPhoto =
        !!target.petImage?.trim() &&
        reports.some((report) => report.status === 'RECEIVED' && report.petImage === target.petImage);
      return isReportedPhoto ? ['REMOVE_PHOTO', 'HIDE_PROFILE', 'NO_ACTION'] : ['HIDE_PROFILE', 'NO_ACTION'];
    }
  }
}

function timeOf(kst: string): number {
  return new Date(kstToIso(kst)).getTime();
}
