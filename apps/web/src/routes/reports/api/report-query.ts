import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import type { HandleReportRequest, ReportDetail } from '../type';
import {
  REPORT_REASON_FILTER_REQUEST_VALUES,
  REPORT_SORT_REQUEST_VALUES,
  REPORT_TAB_REQUEST_VALUES,
  REPORT_TARGET_TYPE_REQUEST_VALUES,
  type ReportFilterRequest,
  type ReportListParams,
  type ReportListRequest,
} from '../type/report-ui';
import { toPeriodRange } from '../util/report-period';
import { getAdjacentReports, getReport, getReportCounts, handleReport, listReports } from './use-reports';

/** 신고 목록 한 페이지 건수. 다른 목록과 같다. */
export const REPORT_PAGE_SIZE = 20;

/**
 * 화면 조건을 서버 조건(검색어·상태·대상 유형·사유 분류·기간·정렬)으로 바꾼다. 이전·다음 신고 요청이 그대로 쓴다.
 * '전체'는 보내지 않고, 앞뒤 공백만 있는 검색어도 보내지 않는다. 기간 선택지는 KST 날짜 범위로 바꾼다.
 */
export const toReportFilterRequest = (params: ReportListParams): ReportFilterRequest => {
  const range = toPeriodRange(params.period, params.from, params.to);
  return {
    keyword: params.keyword.trim() || undefined,
    status: REPORT_TAB_REQUEST_VALUES[params.status],
    targetType: params.targetType === 'all' ? undefined : REPORT_TARGET_TYPE_REQUEST_VALUES[params.targetType],
    reasonCategory: params.reason === 'all' ? undefined : REPORT_REASON_FILTER_REQUEST_VALUES[params.reason],
    from: range.from,
    to: range.to,
    sort: REPORT_SORT_REQUEST_VALUES[params.sort],
  };
};

/** 화면 조건과 페이지(1부터)를 `GET /reports` 요청 값으로 바꾼다. */
export const toReportListRequest = (params: ReportListParams, page: number): ReportListRequest => ({
  ...toReportFilterRequest(params),
  page,
  size: REPORT_PAGE_SIZE,
});

/**
 * 신고 목록 조회 옵션. 로그인 계정을 조회 키 끝에 붙여, 조건이 바뀌는 동안 같은 계정의 이전 결과만 자리 표시로 유지한다.
 * 조회 키 앞부분은 생성 훅의 `getListReportsQueryKey`와 같은 모양이다.
 */
export const reportListQueryOptions = (email: string, request: ReportListRequest) =>
  queryOptions({
    queryKey: ['/reports', request, email],
    queryFn: ({ signal }) => listReports(request, undefined, signal),
    meta: { errorToast: { id: 'reports-list-error', message: '목록 조회에 실패했습니다.' } },
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey.at(-1) === email ? previousData : undefined,
  });

/** 상태별 신고 대상 수 조회 옵션. 상태 탭 숫자와 사이드바 '신고 관리' 배지가 함께 쓴다. */
export const reportCountsQueryOptions = () =>
  queryOptions({
    queryKey: ['/reports/counts'],
    queryFn: ({ signal }) => getReportCounts(undefined, signal),
  });

/**
 * 신고 상세 조회 옵션. 계정이 바뀌면 이전 계정의 상세를 쓰지 않도록 키 끝에 이메일을 붙이고, 없는 신고(404)는 다시 시도하지 않는다.
 * 조회 키 앞부분은 생성 훅의 `getGetReportQueryKey`와 같은 모양이다.
 */
export const reportDetailQueryOptions = (email: string, id: number) =>
  queryOptions({
    queryKey: [`/reports/${id}`, email],
    queryFn: ({ signal }) => getReport(id, undefined, signal),
    retry: false,
  });

/** 이전·다음 신고 조회 옵션. 조회 키 앞부분은 생성 훅의 `getGetAdjacentReportsQueryKey`와 같은 모양이다. */
export const reportAdjacentQueryOptions = (email: string, id: number, request: ReportFilterRequest) =>
  queryOptions({
    queryKey: [`/reports/${id}/adjacent`, request, email],
    queryFn: ({ signal }) => getAdjacentReports(id, request, undefined, signal),
  });

/**
 * 신고 처리(`POST /reports/{id}/actions`) 변경 훅. 성공 응답으로 상세를 바꾸고,
 * 목록·상태별 수·이전·다음 신고를 다시 읽게 한다.
 */
export const useHandleReport = (email: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: HandleReportRequest }) => handleReport(id, data),
    onSuccess: (report: ReportDetail) => {
      queryClient.setQueryData(reportDetailQueryOptions(email, report.id).queryKey, report);
      void queryClient.invalidateQueries({ queryKey: ['/reports'] });
      void queryClient.invalidateQueries({ queryKey: reportCountsQueryOptions().queryKey });
      void queryClient.invalidateQueries({
        predicate: (query) => String(query.queryKey[0]).endsWith('/adjacent'),
      });
    },
  });
};
