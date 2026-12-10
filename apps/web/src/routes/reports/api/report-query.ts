import { queryOptions } from '@tanstack/react-query';
import type { ListReportsParams } from '../type';
import {
  REPORT_REASON_FILTER_REQUEST_VALUES,
  REPORT_TAB_REQUEST_VALUES,
  REPORT_TARGET_TYPE_REQUEST_VALUES,
  type ReportListParams,
} from '../type/report-ui';
import { toPeriodRange } from '../util/report-period';
// API 연결 전까지 가짜 조회 함수를 쓴다. 연결할 때는 './use-reports'에서 같은 이름으로 가져온다.
import { getReportCounts, listReports } from './report-mock';

/** 신고 목록 한 페이지 건수. 다른 목록과 같다. */
export const REPORT_PAGE_SIZE = 20;

/**
 * 화면 조건과 페이지(1부터)를 `GET /reports` 요청 값으로 바꾼다.
 * '전체'는 보내지 않고, 앞뒤 공백만 있는 검색어도 보내지 않는다. 기간 선택지는 KST 날짜 범위로 바꾼다.
 */
export const toReportListRequest = (params: ReportListParams, page: number): ListReportsParams => {
  const range = toPeriodRange(params.period, params.from, params.to);
  return {
    keyword: params.keyword.trim() || undefined,
    status: REPORT_TAB_REQUEST_VALUES[params.status],
    targetType: params.targetType === 'all' ? undefined : REPORT_TARGET_TYPE_REQUEST_VALUES[params.targetType],
    reasonCategory: params.reason === 'all' ? undefined : REPORT_REASON_FILTER_REQUEST_VALUES[params.reason],
    from: range.from,
    to: range.to,
    page,
    size: REPORT_PAGE_SIZE,
  };
};

/**
 * 신고 목록 조회 옵션. 로그인 계정을 조회 키 끝에 붙여, 조건이 바뀌는 동안 같은 계정의 이전 결과만 자리 표시로 유지한다.
 * 조회 키 앞부분은 생성 훅의 `getListReportsQueryKey`와 같은 모양이다.
 */
export const reportListQueryOptions = (email: string, request: ListReportsParams) =>
  queryOptions({
    queryKey: ['/reports', request, email],
    queryFn: () => listReports(request),
    meta: { errorToast: { id: 'reports-list-error', message: '목록 조회에 실패했습니다.' } },
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey.at(-1) === email ? previousData : undefined,
  });

/** 상태별 신고 대상 수 조회 옵션. 상태 탭 숫자와 사이드바 '신고 관리' 배지가 함께 쓴다. */
export const reportCountsQueryOptions = () =>
  queryOptions({
    queryKey: ['/reports/counts'],
    queryFn: () => getReportCounts(),
  });
