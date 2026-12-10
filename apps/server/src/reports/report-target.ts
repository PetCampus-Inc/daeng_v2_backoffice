import { kstToIso } from '../common/time.js';
import type { ReportDetailRows } from './report-reader.js';
import type { ReportAction, ReportTargetState } from './report-types.js';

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

export function isModifiedAfterReport(rows: ReportDetailRows, state: ReportTargetState): boolean {
  const { reportCase, target, reports } = rows;
  const pending = reports.filter((report) => report.status === 'RECEIVED');
  if (reportCase.status !== 'RECEIVED' || pending.length === 0) return false;
  if (state !== 'VISIBLE' && state !== 'HIDDEN_FROM_REPORTERS') return false;
  switch (reportCase.targetType) {
    case 'REVIEW':
      return (
        target.reviewUpdatedAt !== null &&
        timeOf(target.reviewUpdatedAt) > Math.max(...pending.map((report) => timeOf(report.createdAt)))
      );
    case 'NEIGHBOR_PROFILE':
      return !pending.some(
        (report) =>
          (report.petName ?? '') === (target.petName ?? '') && (report.petImage ?? '') === (target.petImage ?? '')
      );
    case 'NEIGHBOR_BUBBLE':
      return false;
  }
}

export function modifiedAtOf(rows: ReportDetailRows, state: ReportTargetState): string | null {
  const { reportCase, target } = rows;
  if (state !== 'VISIBLE' && state !== 'HIDDEN_FROM_REPORTERS' && state !== 'EXPOSURE_OFF') return null;
  const changedAt =
    reportCase.targetType === 'REVIEW'
      ? target.reviewUpdatedAt
      : reportCase.targetType === 'NEIGHBOR_PROFILE'
        ? target.petNameImageChangedAt
        : null;
  if (changedAt === null || timeOf(changedAt) <= timeOf(reportCase.firstReportedAt)) return null;
  return kstToIso(changedAt);
}

export function availableActionsOf(rows: ReportDetailRows, state: ReportTargetState): ReportAction[] {
  const { reportCase, target, reports } = rows;
  if (reportCase.status !== 'RECEIVED') return [];
  if (state !== 'VISIBLE' && state !== 'HIDDEN_FROM_REPORTERS') return ['NO_ACTION'];
  if (isModifiedAfterReport(rows, state)) return ['NO_ACTION'];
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
