import type { ServiceReportTargetType } from '../service-database/service-schema.js';

export const REPORT_STATUSES = ['RECEIVED', 'ACTION_TAKEN', 'NO_ACTION'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_ACTIONS = ['DELETE_REVIEW', 'DELETE_BUBBLE', 'REMOVE_PHOTO', 'HIDE_PROFILE', 'NO_ACTION'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

export const REPORT_REASONS_BY_CATEGORY = {
  ABUSE: ['ABUSIVE_OR_DISCRIMINATORY', 'BUBBLE_ABUSIVE', 'PROFILE_ABUSIVE_NAME'],
  PERSONAL_INFO: ['PERSONAL_INFORMATION', 'BUBBLE_PERSONAL_INFO', 'PROFILE_PERSONAL_INFO'],
  ADVERTISEMENT: ['ADVERTISEMENT', 'BUBBLE_AD', 'PROFILE_AD'],
  SEXUAL: ['BUBBLE_SEXUAL', 'PROFILE_SEXUAL_PHOTO'],
  UNRELATED: ['UNRELATED', 'PROFILE_UNRELATED_PHOTO'],
  FALSE_OR_MALICIOUS: ['FALSE_OR_MALICIOUS'],
  REPETITIVE: ['REPETITIVE', 'BUBBLE_REPEATED'],
  RIGHTS_INFRINGEMENT: ['COPYRIGHT_INFRINGEMENT'],
  OTHER: ['OTHER', 'BUBBLE_OTHER', 'PROFILE_OTHER'],
} as const;

export type ReportReasonCategory = keyof typeof REPORT_REASONS_BY_CATEGORY;
export type ReportReason = (typeof REPORT_REASONS_BY_CATEGORY)[ReportReasonCategory][number];

export const REPORT_REASON_CATEGORIES = Object.keys(REPORT_REASONS_BY_CATEGORY) as [
  ReportReasonCategory,
  ...ReportReasonCategory[],
];
export const REPORT_REASONS = Object.values(REPORT_REASONS_BY_CATEGORY).flat() as [ReportReason, ...ReportReason[]];

export const REPORT_NO_ACTION_REASONS = ['NOT_VIOLATION', 'MODIFIED_AFTER_REPORT', 'TARGET_GONE'] as const;
export type ReportNoActionReason = (typeof REPORT_NO_ACTION_REASONS)[number];

export type ReportTargetState =
  | 'VISIBLE'
  | 'HIDDEN_FROM_REPORTERS'
  | 'EXPIRED'
  | 'DELETED_BY_AUTHOR'
  | 'EXPOSURE_OFF'
  | 'REMOVED_BY_OPERATOR';

export const REPORT_SORTS = ['LATEST', 'OLDEST'] as const;
export type ReportSort = (typeof REPORT_SORTS)[number];

export interface ReportFilter {
  sort: ReportSort;
  keyword?: string;
  status?: ReportStatus;
  targetType?: ServiceReportTargetType;
  reasonCategory?: ReportReasonCategory;
  from?: string;
  to?: string;
}
