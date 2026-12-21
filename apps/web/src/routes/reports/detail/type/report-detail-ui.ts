import { ReportAction } from '../../type/report-action';
import { ReportHandledHistoryNoActionReason } from '../../type/report-handled-history-no-action-reason';
import { ReportTargetState } from '../../type/report-target-state';
import { ReportTargetType } from '../../type/report-target-type';

/** 화면에 보이는 대상 ID 접두어(명세 `ReportSummary.targetId`). 상단 경로에 `리뷰 R-88213`처럼 붙인다. */
export const REPORT_TARGET_ID_PREFIXES: Record<ReportTargetType, string> = {
  [ReportTargetType.REVIEW]: 'R-',
  [ReportTargetType.NEIGHBOR_BUBBLE]: 'B-',
  [ReportTargetType.NEIGHBOR_PROFILE]: 'D-',
};

/** 제목·현재 상태 줄에 쓰는 짧은 대상 이름. 예: '해피독 유치원 리뷰 신고', '현재 말풍선 노출 중'. */
export const REPORT_TARGET_SHORT_LABELS: Record<ReportTargetType, string> = {
  [ReportTargetType.REVIEW]: '리뷰',
  [ReportTargetType.NEIGHBOR_BUBBLE]: '말풍선',
  [ReportTargetType.NEIGHBOR_PROFILE]: '프로필',
};

/** 대상의 현재 상태 글자. 신고자에게만 숨겨짐은 숨겨진 인원과 함께 따로 만든다. */
export const REPORT_TARGET_STATE_LABELS: Record<ReportTargetState, string> = {
  [ReportTargetState.VISIBLE]: '노출 중',
  [ReportTargetState.HIDDEN_FROM_REPORTERS]: '신고자에게만 숨겨짐',
  [ReportTargetState.EXPIRED]: '만료됨',
  [ReportTargetState.DELETED_BY_AUTHOR]: '작성자가 삭제함',
  [ReportTargetState.EXPOSURE_OFF]: '보호자가 노출을 끔',
  [ReportTargetState.REMOVED_BY_OPERATOR]: '운영 삭제됨',
};

/** 작성자 카드 제목. 프로필은 보호자다. */
export const REPORT_AUTHOR_CARD_TITLES: Record<ReportTargetType, string> = {
  [ReportTargetType.REVIEW]: '리뷰 작성자',
  [ReportTargetType.NEIGHBOR_BUBBLE]: '말풍선 작성자',
  [ReportTargetType.NEIGHBOR_PROFILE]: '보호자',
};

/** 조치 이름(명세 `ReportAction`). */
export const REPORT_ACTION_LABELS: Record<ReportAction, string> = {
  [ReportAction.DELETE_REVIEW]: '리뷰 삭제',
  [ReportAction.DELETE_BUBBLE]: '말풍선 삭제',
  [ReportAction.REMOVE_PHOTO]: '사진 내리기',
  [ReportAction.HIDE_PROFILE]: '프로필 숨기기',
  [ReportAction.NO_ACTION]: '조치 없음',
};

/** 조치를 고르면 앱에서 일어나는 일. 조치 없음 설명은 대상 유형마다 달라 따로 만든다. */
export const REPORT_ACTION_DESCRIPTIONS: Record<Exclude<ReportAction, 'NO_ACTION'>, string> = {
  [ReportAction.DELETE_REVIEW]: '유치원 상세 리뷰 목록·리뷰 수·평균 별점에서 바로 빠져요',
  [ReportAction.DELETE_BUBBLE]: '멍이웃 지도에서 바로 사라져요',
  [ReportAction.REMOVE_PHOTO]: '기본 프로필 이미지로 바뀌어요. 이름은 그대로예요',
  [ReportAction.HIDE_PROFILE]:
    '보호자 프로필이 모든 멍이웃 사용자에게 안 보여요. 대표 강아지를 바꿔도 다시 보이지 않아요',
};

/** 처리 확인창 제목(조치별). */
export const REPORT_ACTION_CONFIRM_TITLES: Record<ReportAction, string> = {
  [ReportAction.DELETE_REVIEW]: '리뷰를 삭제할까요?',
  [ReportAction.DELETE_BUBBLE]: '말풍선을 삭제할까요?',
  [ReportAction.HIDE_PROFILE]: '보호자 프로필을 숨길까요?',
  [ReportAction.REMOVE_PHOTO]: '프로필 사진을 내릴까요?',
  [ReportAction.NO_ACTION]: '조치 없음으로 처리할까요?',
};

/** 처리 확인창의 확인 버튼 글자(조치별). */
export const REPORT_ACTION_CONFIRM_LABELS: Record<ReportAction, string> = {
  [ReportAction.DELETE_REVIEW]: '리뷰 삭제하기',
  [ReportAction.DELETE_BUBBLE]: '말풍선 삭제하기',
  [ReportAction.HIDE_PROFILE]: '프로필 숨기기',
  [ReportAction.REMOVE_PHOTO]: '사진 내리기',
  [ReportAction.NO_ACTION]: '조치 없음으로 처리',
};

/** 이름이 들어가지 않는 조치의 확인창 설명. 나머지 조치는 이름·대상 유형을 넣어 따로 만든다. */
export const REPORT_ACTION_CONFIRM_DESCRIPTIONS: Partial<Record<ReportAction, string>> = {
  [ReportAction.DELETE_REVIEW]: '삭제하면 유치원 상세에서 바로 빠지고 리뷰 수·평균 별점이 다시 계산돼요.',
  [ReportAction.DELETE_BUBBLE]: '삭제하면 멍이웃 지도에서 바로 사라져요.',
};

/** 처리 확인창 아래 경고. 1차에는 처리를 되돌리는 기능이 없다. */
export const REPORT_HANDLE_IRREVERSIBLE_WARNING = '처리하면 되돌릴 수 없어요.';

/** 대상 유형마다 처리하기 카드에 보여 줄 조치(명세 `ReportAction`). 위에서부터 이 순서로 보인다. */
export const REPORT_ACTIONS_BY_TARGET_TYPE: Record<ReportTargetType, readonly ReportAction[]> = {
  [ReportTargetType.REVIEW]: [ReportAction.DELETE_REVIEW, ReportAction.NO_ACTION],
  [ReportTargetType.NEIGHBOR_BUBBLE]: [ReportAction.DELETE_BUBBLE, ReportAction.NO_ACTION],
  [ReportTargetType.NEIGHBOR_PROFILE]: [ReportAction.REMOVE_PHOTO, ReportAction.HIDE_PROFILE, ReportAction.NO_ACTION],
};

/** 조치 없음의 이유 글자. 처리 이력·처리 결과에 `조치 없음 (위반 아님)`처럼 붙는다. */
export const REPORT_NO_ACTION_REASON_LABELS: Record<NonNullable<ReportHandledHistoryNoActionReason>, string> = {
  [ReportHandledHistoryNoActionReason.NOT_VIOLATION]: '위반 아님',
  [ReportHandledHistoryNoActionReason.MODIFIED_AFTER_REPORT]: '신고 후 수정됨',
  [ReportHandledHistoryNoActionReason.TARGET_GONE]: '대상 만료·삭제',
};

/** 조치 메모 최대 글자 수(명세 `HandleReportRequest.memo`). */
export const REPORT_MEMO_MAX_LENGTH = 500;

/** 결과 알림을 보내는 방식. 명세에 필드가 없는 고정 알림 정책이라 상수로 둔다. */
export const REPORT_RESULT_NOTIFICATION_CHANNEL = '알림함, 푸시 없음';

/** 처리 결과 카드 아래 안내. 1차에는 처리를 되돌리는 기능이 없다. */
export const REPORT_RESULT_UNDO_NOTICE =
  '처리를 되돌리는 기능은 1차에 없어요. 잘못 처리했다면 개발팀에 복구를 요청해 주세요.';

/** 탈퇴한 사용자(이름이 `null`) 자리에 쓰는 글자. */
export const WITHDRAWN_USER_LABEL = '탈퇴한 사용자';
