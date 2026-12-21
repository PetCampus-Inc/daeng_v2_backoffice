import { formatCount } from '@/util/count-format';
import { formatProfileName } from '@/util/profile';
import type { ReportDetail, ReportHandledHistory, ReportReopenedHistory, ReportResult } from '../../type';
import { ReportAction } from '../../type/report-action';
import { ReportHandledHistoryType } from '../../type/report-handled-history-type';
import { ReportProfileSnapshotPetGender } from '../../type/report-profile-snapshot-pet-gender';
import { ReportTargetState } from '../../type/report-target-state';
import { ReportTargetType } from '../../type/report-target-type';
import { REPORT_STATUS_LABELS, REPORT_TARGET_TYPE_LABELS } from '../../type/report-ui';
import {
  REPORT_ACTION_CONFIRM_DESCRIPTIONS,
  REPORT_ACTION_DESCRIPTIONS,
  REPORT_ACTION_LABELS,
  REPORT_ACTIONS_BY_TARGET_TYPE,
  REPORT_NO_ACTION_REASON_LABELS,
  REPORT_TARGET_ID_PREFIXES,
  REPORT_TARGET_SHORT_LABELS,
  REPORT_RESULT_NOTIFICATION_CHANNEL,
  REPORT_TARGET_STATE_LABELS,
  WITHDRAWN_USER_LABEL,
} from '../type/report-detail-ui';

/** 상단 경로 마지막 단계 `{대상 유형} {대상 ID}`. 예: `리뷰 R-88213`, `멍이웃 말풍선 B-20518`. */
export function formatReportTargetPath({ targetType, targetId }: Pick<ReportDetail, 'targetType' | 'targetId'>) {
  return `${REPORT_TARGET_TYPE_LABELS[targetType]} ${REPORT_TARGET_ID_PREFIXES[targetType]}${targetId}`;
}

/** 화면 제목 `{대상 이름} {대상 유형} 신고`. 예: `해피독 유치원 리뷰 신고`. */
export function formatReportTitle({ targetName, targetType }: Pick<ReportDetail, 'targetName' | 'targetType'>) {
  return `${targetName} ${REPORT_TARGET_SHORT_LABELS[targetType]} 신고`;
}

/** 제목 아래 대상의 현재 상태 한 줄. 예: `현재 리뷰 노출 중`, `현재 신고자 1명에게만 숨겨짐`. */
export function formatTargetState({
  targetType,
  targetState,
  hiddenReporterCount,
}: Pick<ReportDetail, 'targetType' | 'targetState' | 'hiddenReporterCount'>) {
  if (targetState === ReportTargetState.HIDDEN_FROM_REPORTERS) {
    return `현재 신고자 ${hiddenReporterCount}명에게만 숨겨짐`;
  }
  // 프로필은 지우지 않고 숨긴다(조치 `HIDE_PROFILE`).
  if (targetState === ReportTargetState.REMOVED_BY_OPERATOR && targetType === ReportTargetType.NEIGHBOR_PROFILE) {
    return '현재 프로필 운영 숨김';
  }
  return `현재 ${REPORT_TARGET_SHORT_LABELS[targetType]} ${REPORT_TARGET_STATE_LABELS[targetState]}`;
}

/** 탈퇴한 사용자(`null`)는 '탈퇴한 사용자'로 보여 준다. */
export function formatUserName(name: string | null) {
  return name ?? WITHDRAWN_USER_LABEL;
}

/** 강아지 이름과 나이 `보리 · 3살`. 나이를 모르면 이름만. */
export function formatPetName(petName: string, petAge: number | null) {
  return petAge === null ? petName : `${petName} · ${petAge}살`;
}

/** 프로필 강아지의 견종·성별 `말티즈 · 남아`. 둘 다 없으면 빈 글자. */
export function formatPetBreedGender(petBreed: string | null, petGender: ReportProfileSnapshotPetGender) {
  const gender =
    petGender === ReportProfileSnapshotPetGender.MALE
      ? '남아'
      : petGender === ReportProfileSnapshotPetGender.FEMALE
        ? '여아'
        : null;
  return [petBreed, gender].filter(Boolean).join(' · ');
}

/** 조치 이름. 조치 없음은 이유가 있으면 `조치 없음 (위반 아님)`처럼 붙인다. */
export function formatActionResult({
  action,
  noActionReason,
}: Pick<ReportHandledHistory, 'action' | 'noActionReason'>) {
  const label = REPORT_ACTION_LABELS[action];
  return noActionReason ? `${label} (${REPORT_NO_ACTION_REASON_LABELS[noActionReason]})` : label;
}

/**
 * 처리 결과 카드의 결과 알림 `신고자 2명 · 작성자 1명 (알림함, 푸시 없음)`.
 * 프로필은 작성자 대신 보호자, 작성자 알림을 안 보냈으면 신고자만, 아무에게도 안 보냈으면 '보내지 않음'.
 */
export function formatResultNotification(
  { notifiedReporterCount, isAuthorNotified }: Pick<ReportResult, 'notifiedReporterCount' | 'isAuthorNotified'>,
  targetType: ReportTargetType
) {
  const authorLabel = targetType === ReportTargetType.NEIGHBOR_PROFILE ? '보호자' : '작성자';
  const recipients = [
    notifiedReporterCount > 0 && `신고자 ${formatCount(notifiedReporterCount)}명`,
    isAuthorNotified && `${authorLabel} 1명`,
  ].filter(Boolean);
  if (recipients.length === 0) return '보내지 않음';
  return `${recipients.join(' · ')} (${REPORT_RESULT_NOTIFICATION_CHANNEL})`;
}

/**
 * 처리 이력 한 줄의 제목·설명. 처리는 `처리자 · 직무 · 조치`와 그 처리의 조치 메모를 쓴다.
 * 처리 결과 카드는 마지막 처리만 보여 주므로, 여러 번 처리한 신고의 이전 메모는 여기서만 볼 수 있다.
 * 다시 접수는 `조치 없음 → 접수`처럼 상태 변화와 새로 신고한 사람을 쓴다.
 */
export function formatHistory(history: ReportHandledHistory | ReportReopenedHistory) {
  if (history.type === ReportHandledHistoryType.HANDLED) {
    return {
      title: `${formatProfileName(history.handler)} · ${formatActionResult(history)}`,
      description: history.memo ? `조치 메모: ${history.memo}` : null,
    };
  }
  const reporter = history.reporterName ? `${history.reporterName}님` : WITHDRAWN_USER_LABEL;
  return {
    title: `${REPORT_STATUS_LABELS[history.previousStatus]} → ${REPORT_STATUS_LABELS.RECEIVED}`,
    description: `${reporter}의 새 신고로 다시 접수됐어요`,
  };
}

/** 처리하기 카드의 조치 선택지 하나. */
export type ReportActionOption = { action: ReportAction; isDisabled: boolean; description: string };

/** 대상 상태 때문에 고를 수 없는 조치의 설명. */
function getUnavailableDescription({ targetState }: Pick<ReportDetail, 'targetState'>) {
  // 만료는 말풍선에만 있다(명세 `ReportTargetState.EXPIRED`).
  if (targetState === ReportTargetState.EXPIRED) return '말풍선이 이미 만료돼 고를 수 없어요';
  if (targetState === ReportTargetState.DELETED_BY_AUTHOR) return '작성자가 이미 삭제해 고를 수 없어요';
  if (targetState === ReportTargetState.EXPOSURE_OFF) return '보호자가 노출을 꺼 고를 수 없어요';
  if (targetState === ReportTargetState.REMOVED_BY_OPERATOR) return '이미 운영 삭제돼 고를 수 없어요';
  return '지금은 고를 수 없어요';
}

/** 조치 없음 설명에서 대상을 가리키는 말. */
const NO_ACTION_TARGET_SUBJECTS: Record<ReportTargetType, string> = {
  [ReportTargetType.REVIEW]: '리뷰는',
  [ReportTargetType.NEIGHBOR_BUBBLE]: '말풍선은',
  [ReportTargetType.NEIGHBOR_PROFILE]: '프로필은',
};

/**
 * 처리하기 카드에 보여 줄 조치 선택지(명세 `ReportDetail.availableActions`).
 * - 리뷰가 아닌 대상이 신고 뒤 수정됐으면 조치 없음만 보여 준다. 리뷰는 수정돼도 삭제할 수 있다.
 * - 그 밖에는 대상 유형의 조치를 모두 보여 주고, 지금 고를 수 없는 조치는 비활성화한다.
 * - 조치 없음만 고를 수 있으면 조치 없음 설명을 '판단 기록을 남긴다'로 바꾼다.
 */
export function getActionOptions(
  report: Pick<ReportDetail, 'targetType' | 'targetState' | 'availableActions' | 'isModifiedAfterReport'>
): ReportActionOption[] {
  const actions =
    report.isModifiedAfterReport && report.targetType !== ReportTargetType.REVIEW
      ? [ReportAction.NO_ACTION]
      : REPORT_ACTIONS_BY_TARGET_TYPE[report.targetType];
  const isOnlyNoAction = report.availableActions.every((action) => action === ReportAction.NO_ACTION);
  return actions.map((action) => {
    const isDisabled = !report.availableActions.includes(action);
    if (action === ReportAction.NO_ACTION) {
      return {
        action,
        isDisabled,
        description: isOnlyNoAction
          ? '판단 기록을 남기고 신고자에게 결과를 알려요'
          : `위반이 아니거나 신고 후 수정돼 지금은 문제없어요. ${NO_ACTION_TARGET_SUBJECTS[report.targetType]} 그대로 보여요`,
      };
    }
    return {
      action,
      isDisabled,
      description: isDisabled ? getUnavailableDescription(report) : REPORT_ACTION_DESCRIPTIONS[action],
    };
  });
}

/**
 * 처리 버튼 위 안내. 접수 중인 신고 수와 알림 받을 신고자 수를 쓰고,
 * 조치 없음이 아닌 조치를 골랐고 작성자가 있으면 작성자(프로필은 보호자) 알림도 알린다.
 */
export function formatHandleNotice(
  report: Pick<ReportDetail, 'targetType' | 'pendingReportCount' | 'notifiableReporterCount' | 'author'>,
  action: ReportAction | null
) {
  const applied = `처리하면 접수 중인 신고 ${report.pendingReportCount}건에 같은 결과가 적용`;
  const base =
    report.notifiableReporterCount > 0
      ? `${applied}되고, 신고자 ${report.notifiableReporterCount}명에게 알림함으로 결과를 보내요.`
      : `${applied}돼요.`;
  if (!action || action === ReportAction.NO_ACTION || !report.author) return base;
  return report.targetType === ReportTargetType.NEIGHBOR_PROFILE
    ? `${base} 보호자에게도 조치 내용과 위반 사유를 알려요.`
    : `${base} 작성자에게도 삭제 사실과 위반 사유를 알려요.`;
}

/**
 * 처리 확인창 설명(조치별). 보호자·강아지 이름은 신고 상세의 작성자·프로필 스냅샷에서 가져오고,
 * 탈퇴 등으로 이름이 없으면 '보호자'·'강아지'처럼 이름 없는 문장으로 쓴다.
 */
export function formatActionConfirmDescription(
  report: Pick<ReportDetail, 'targetType' | 'author' | 'snapshot'>,
  action: ReportAction
) {
  if (action === ReportAction.NO_ACTION) return `${NO_ACTION_TARGET_SUBJECTS[report.targetType]} 그대로 보여요.`;
  if (action === ReportAction.HIDE_PROFILE) {
    const owner = report.author?.name ? `${report.author.name}님의 프로필` : '보호자 프로필';
    return `${owner} 전체가 모든 사용자에게 안 보여요. 대표 강아지를 바꿔도 다시 보이지 않아요.`;
  }
  if (action === ReportAction.REMOVE_PHOTO) {
    const petName = report.snapshot.type === ReportTargetType.NEIGHBOR_PROFILE ? report.snapshot.petName : null;
    const photo = petName ? `${petName}의 프로필 사진` : '강아지 프로필 사진';
    return `${photo}이 기본 이미지로 바뀌어요. 이름은 그대로예요.`;
  }
  return REPORT_ACTION_CONFIRM_DESCRIPTIONS[action] ?? '';
}

/**
 * 처리 확인창의 결과 알림. 처리 전이라 알림 받을 신고자 수를 쓰고,
 * 작성자(프로필은 보호자)는 조치 없음이 아니고 탈퇴하지 않았을 때만 센다(`formatHandleNotice`와 같은 규칙).
 */
export function formatPendingNotification(
  report: Pick<ReportDetail, 'targetType' | 'notifiableReporterCount' | 'author'>,
  action: ReportAction
) {
  return formatResultNotification(
    {
      notifiedReporterCount: report.notifiableReporterCount,
      isAuthorNotified: action !== ReportAction.NO_ACTION && !!report.author,
    },
    report.targetType
  );
}
