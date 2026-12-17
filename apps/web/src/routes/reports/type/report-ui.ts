import { SortParameter } from '@/type/sort-parameter';
import type { GetAdjacentReportsParams } from './get-adjacent-reports-params';
import type { ListReportsParams } from './list-reports-params';
import { ReportReason } from './report-reason';
import { ReportReasonCategory } from './report-reason-category';
import { ReportStatus } from './report-status';
import { ReportTargetType } from './report-target-type';

/** 신고 처리 상태 글자. 목록 배지·탭이 함께 쓴다. */
export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  [ReportStatus.RECEIVED]: '접수',
  [ReportStatus.ACTION_TAKEN]: '조치 완료',
  [ReportStatus.NO_ACTION]: '조치 없음',
};

/**
 * 상태 탭(접수 기본 · 조치 완료 · 조치 없음 · 전체). 화면 주소(`?status=`)에는 이 값을 남기고,
 * 탭 숫자는 같은 이름의 `ReportCounts` 값을 쓴다.
 */
export const REPORT_TABS = ['received', 'actionTaken', 'noAction', 'all'] as const;
export type ReportTab = (typeof REPORT_TABS)[number];
export const REPORT_TAB_LABELS: Record<ReportTab, string> = {
  received: REPORT_STATUS_LABELS.RECEIVED,
  actionTaken: REPORT_STATUS_LABELS.ACTION_TAKEN,
  noAction: REPORT_STATUS_LABELS.NO_ACTION,
  all: '전체',
};
/** 탭에 맞는 서버 상태. 전체 탭은 상태를 보내지 않는다. */
export const REPORT_TAB_REQUEST_VALUES: Record<ReportTab, ReportStatus | undefined> = {
  received: ReportStatus.RECEIVED,
  actionTaken: ReportStatus.ACTION_TAKEN,
  noAction: ReportStatus.NO_ACTION,
  all: undefined,
};
/**
 * 탭이 비었을 때 문구. 접수는 Figma 문구이고, 나머지 탭은 Figma가 없어 탭에 맞게 정했다(개발에서 정함).
 * 검색·필터가 걸린 '검색 결과 없음'은 탭과 관계없이 같은 문구를 쓴다.
 */
export const REPORT_EMPTY_COPY: Record<ReportTab, { title: string; description: string }> = {
  received: { title: '처리할 신고가 없어요', description: '새 신고가 들어오면 디스코드와 알림 센터로 알려드려요.' },
  actionTaken: { title: '조치 완료한 신고가 없어요', description: '접수된 신고에 조치하면 여기에 모여요.' },
  noAction: {
    title: '조치 없음으로 끝낸 신고가 없어요',
    description: '접수된 신고를 조치 없음으로 처리하면 여기에 모여요.',
  },
  all: { title: '들어온 신고가 없어요', description: '새 신고가 들어오면 디스코드와 알림 센터로 알려드려요.' },
};

/** 대상 유형. 화면 주소(`?targetType=`)에는 소문자 값을 남기고, 서버에는 대문자로 보낸다. */
export const REPORT_TARGET_TYPES = ['review', 'bubble', 'profile'] as const;
export type ReportTargetTypeUi = (typeof REPORT_TARGET_TYPES)[number];
export const REPORT_TARGET_TYPE_REQUEST_VALUES: Record<ReportTargetTypeUi, ReportTargetType> = {
  review: ReportTargetType.REVIEW,
  bubble: ReportTargetType.NEIGHBOR_BUBBLE,
  profile: ReportTargetType.NEIGHBOR_PROFILE,
};
export const REPORT_TARGET_TYPE_LABELS: Record<ReportTargetType, string> = {
  [ReportTargetType.REVIEW]: '리뷰',
  [ReportTargetType.NEIGHBOR_BUBBLE]: '멍이웃 말풍선',
  [ReportTargetType.NEIGHBOR_PROFILE]: '멍이웃 프로필',
};

/** 앱에서 고른 신고 사유의 원래 문구(명세 `ReportReason`). 목록의 '주요 사유'에 그대로 보인다. */
export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  [ReportReason.ABUSIVE_OR_DISCRIMINATORY]: '욕설·비방·차별 표현이 있어요',
  [ReportReason.PERSONAL_INFORMATION]: '개인정보가 포함되어 있어요',
  [ReportReason.ADVERTISEMENT]: '광고·홍보성 내용이에요',
  [ReportReason.UNRELATED]: '유치원과 관련 없는 내용이에요',
  [ReportReason.FALSE_OR_MALICIOUS]: '허위 내용 또는 악의적인 내용이에요',
  [ReportReason.REPETITIVE]: '같은 내용이 반복돼요',
  [ReportReason.COPYRIGHT_INFRINGEMENT]: '저작권 등 권리 침해가 있어요',
  [ReportReason.OTHER]: '기타',
  [ReportReason.BUBBLE_ABUSIVE]: '욕설·비방·차별 표현이 있어요',
  [ReportReason.BUBBLE_PERSONAL_INFO]: '연락처·위치 등 개인정보가 있어요',
  [ReportReason.BUBBLE_AD]: '광고·홍보성 내용이에요',
  [ReportReason.BUBBLE_SEXUAL]: '선정적이거나 불쾌한 내용이에요',
  [ReportReason.BUBBLE_REPEATED]: '같은 내용이 반복돼요',
  [ReportReason.BUBBLE_OTHER]: '기타',
  [ReportReason.PROFILE_UNRELATED_PHOTO]: '강아지와 관련 없는 사진이에요',
  [ReportReason.PROFILE_SEXUAL_PHOTO]: '선정적이거나 불쾌한 사진이에요',
  [ReportReason.PROFILE_ABUSIVE_NAME]: '이름에 욕설·비방·차별 표현이 있어요',
  [ReportReason.PROFILE_PERSONAL_INFO]: '개인정보가 포함되어 있어요',
  [ReportReason.PROFILE_AD]: '광고·홍보성 내용이에요',
  [ReportReason.PROFILE_OTHER]: '기타',
};

/** 대상 유형마다 앱에서 고를 수 있는 신고 사유(명세 `ReportReason`). */
export const REPORT_REASONS_BY_TARGET_TYPE: Record<ReportTargetType, readonly ReportReason[]> = {
  [ReportTargetType.REVIEW]: [
    ReportReason.UNRELATED,
    ReportReason.ADVERTISEMENT,
    ReportReason.PERSONAL_INFORMATION,
    ReportReason.ABUSIVE_OR_DISCRIMINATORY,
    ReportReason.FALSE_OR_MALICIOUS,
    ReportReason.COPYRIGHT_INFRINGEMENT,
    ReportReason.REPETITIVE,
    ReportReason.OTHER,
  ],
  [ReportTargetType.NEIGHBOR_BUBBLE]: [
    ReportReason.BUBBLE_ABUSIVE,
    ReportReason.BUBBLE_PERSONAL_INFO,
    ReportReason.BUBBLE_AD,
    ReportReason.BUBBLE_SEXUAL,
    ReportReason.BUBBLE_REPEATED,
    ReportReason.BUBBLE_OTHER,
  ],
  [ReportTargetType.NEIGHBOR_PROFILE]: [
    ReportReason.PROFILE_UNRELATED_PHOTO,
    ReportReason.PROFILE_SEXUAL_PHOTO,
    ReportReason.PROFILE_ABUSIVE_NAME,
    ReportReason.PROFILE_PERSONAL_INFO,
    ReportReason.PROFILE_AD,
    ReportReason.PROFILE_OTHER,
  ],
};

/** 신고 사유 분류 9개. 드롭다운 순서이며 화면 주소(`?reason=`)에는 이 값을 남긴다. */
export const REPORT_REASON_FILTERS = [
  'abuse',
  'personalInfo',
  'advertisement',
  'sexual',
  'unrelated',
  'falseOrMalicious',
  'repetitive',
  'rightsInfringement',
  'other',
] as const;
export type ReportReasonFilter = (typeof REPORT_REASON_FILTERS)[number];
export const REPORT_REASON_FILTER_REQUEST_VALUES: Record<ReportReasonFilter, ReportReasonCategory> = {
  abuse: ReportReasonCategory.ABUSE,
  personalInfo: ReportReasonCategory.PERSONAL_INFO,
  advertisement: ReportReasonCategory.ADVERTISEMENT,
  sexual: ReportReasonCategory.SEXUAL,
  unrelated: ReportReasonCategory.UNRELATED,
  falseOrMalicious: ReportReasonCategory.FALSE_OR_MALICIOUS,
  repetitive: ReportReasonCategory.REPETITIVE,
  rightsInfringement: ReportReasonCategory.RIGHTS_INFRINGEMENT,
  other: ReportReasonCategory.OTHER,
};
export const REPORT_REASON_FILTER_LABELS: Record<ReportReasonFilter, string> = {
  abuse: '욕설·비방',
  personalInfo: '개인정보',
  advertisement: '광고·홍보',
  sexual: '선정·불쾌',
  unrelated: '관련 없음',
  falseOrMalicious: '허위·악의',
  repetitive: '반복',
  rightsInfringement: '권리 침해',
  other: '기타',
};

/** 분류마다 묶이는 신고 사유(명세 `ReportReasonCategory`). */
export const REPORT_REASONS_BY_CATEGORY: Record<ReportReasonCategory, readonly ReportReason[]> = {
  [ReportReasonCategory.ABUSE]: [
    ReportReason.ABUSIVE_OR_DISCRIMINATORY,
    ReportReason.BUBBLE_ABUSIVE,
    ReportReason.PROFILE_ABUSIVE_NAME,
  ],
  [ReportReasonCategory.PERSONAL_INFO]: [
    ReportReason.PERSONAL_INFORMATION,
    ReportReason.BUBBLE_PERSONAL_INFO,
    ReportReason.PROFILE_PERSONAL_INFO,
  ],
  [ReportReasonCategory.ADVERTISEMENT]: [ReportReason.ADVERTISEMENT, ReportReason.BUBBLE_AD, ReportReason.PROFILE_AD],
  [ReportReasonCategory.SEXUAL]: [ReportReason.BUBBLE_SEXUAL, ReportReason.PROFILE_SEXUAL_PHOTO],
  [ReportReasonCategory.UNRELATED]: [ReportReason.UNRELATED, ReportReason.PROFILE_UNRELATED_PHOTO],
  [ReportReasonCategory.FALSE_OR_MALICIOUS]: [ReportReason.FALSE_OR_MALICIOUS],
  [ReportReasonCategory.REPETITIVE]: [ReportReason.REPETITIVE, ReportReason.BUBBLE_REPEATED],
  [ReportReasonCategory.RIGHTS_INFRINGEMENT]: [ReportReason.COPYRIGHT_INFRINGEMENT],
  [ReportReasonCategory.OTHER]: [ReportReason.OTHER, ReportReason.BUBBLE_OTHER, ReportReason.PROFILE_OTHER],
};

/** 기간 선택지. 화면 주소(`?period=`)에는 이 값을 남기고, 직접 선택만 `from`·`to`를 함께 남긴다. */
export const REPORT_PERIODS = ['all', 'today', 'last7Days', 'last30Days', 'custom'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];
export const REPORT_PERIOD_LABELS: Record<ReportPeriod, string> = {
  all: '전체 기간',
  today: '오늘',
  last7Days: '최근 7일',
  last30Days: '최근 30일',
  custom: '직접 선택',
};

/** 마지막 신고일 정렬. 화면 주소(`?sort=`)에는 소문자로 남기고, 서버에는 대문자로 보낸다. */
export const REPORT_SORTS = ['latest', 'oldest'] as const;
export type ReportSort = (typeof REPORT_SORTS)[number];
/** 화면 정렬에 맞는 서버 값(대문자). */
export const REPORT_SORT_REQUEST_VALUES: Record<ReportSort, SortParameter> = {
  latest: SortParameter.LATEST,
  oldest: SortParameter.OLDEST,
};

/**
 * 화면의 신고 목록 조건. 날짜는 KST `YYYY-MM-DD`이고 직접 선택일 때만 채운다.
 * 대상 유형에 없는 신고 사유는 '전체'(`all`)로 바뀐 값이다.
 */
export type ReportListParams = {
  status: ReportTab;
  keyword: string;
  targetType: ReportTargetTypeUi | 'all';
  reason: ReportReasonFilter | 'all';
  period: ReportPeriod;
  from: string;
  to: string;
  sort: ReportSort;
};

/**
 * 이전·다음 신고 요청 값. 신고 API 명세에는 아직 정렬(`sort`)이 없어 다른 목록의 공통 정렬 값을 더했다.
 * 명세에 생기면 생성 타입(`GetAdjacentReportsParams`)만 쓴다.
 */
export type ReportFilterRequest = GetAdjacentReportsParams & { sort?: SortParameter };
/** 신고 목록 요청 값. 정렬은 `ReportFilterRequest`와 같은 이유로 더했다. */
export type ReportListRequest = ListReportsParams & { sort?: SortParameter };
