import { Badge } from '@/ui/atoms/badge';
import type { ReportStatus } from '../type/report-status';
import { REPORT_STATUS_LABELS } from '../type/report-ui';

/** 상태별 배지 색(design.md 3.4): 접수는 우리가 처리할 차례라 노랑, 조치 완료·조치 없음은 처리가 끝나 회색. */
const STATUS_BADGE_VARIANTS = {
  RECEIVED: 'warning',
  ACTION_TAKEN: 'default',
  NO_ACTION: 'default',
} as const satisfies Record<ReportStatus, string>;

/** 신고 상태 배지. */
export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  return <Badge variant={STATUS_BADGE_VARIANTS[status]}>{REPORT_STATUS_LABELS[status]}</Badge>;
}
