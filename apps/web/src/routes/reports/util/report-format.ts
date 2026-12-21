import type { ReportSummary } from '../type/report-summary';
import { ReportTargetType } from '../type/report-target-type';

/**
 * 신고 내용 칸 둘째 줄의 대상 글자. 리뷰 `리뷰 R-{ID} · 유치원 이름`, 말풍선 `말풍선 B-{ID} · 강아지 이름`,
 * 프로필은 첫째 줄에 이름이 있어 `강아지 D-{ID}`만 쓴다.
 */
export function formatReportTarget({ targetType, targetId, targetName }: ReportSummary) {
  if (targetType === ReportTargetType.REVIEW) return `리뷰 R-${targetId} · ${targetName}`;
  if (targetType === ReportTargetType.NEIGHBOR_BUBBLE) return `말풍선 B-${targetId} · ${targetName}`;
  return `강아지 D-${targetId}`;
}
