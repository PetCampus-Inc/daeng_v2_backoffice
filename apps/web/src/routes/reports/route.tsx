import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { InboxIcon, SearchIcon } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useRetainedList } from '@/api/use-retained-list';
import { useAuthStore } from '@/store/auth';
import { Badge } from '@/ui/atoms/badge';
import { Button } from '@/ui/atoms/button';
import { Card } from '@/ui/atoms/card';
import { Input } from '@/ui/atoms/input';
import {
  Pagination,
  PaginationButton,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '@/ui/atoms/pagination';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/atoms/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/atoms/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/atoms/tabs';
import { ListState } from '@/ui/molecules/list-state';
import { RetainedListError } from '@/ui/molecules/retained-list-error';
import { formatCount } from '@/util/count-format';
import { formatDate } from '@/util/date-format';
import { KEYWORD_MAX_LENGTH } from '@/util/keyword-max-length';
import { formatDocumentTitle, PAGES } from '@/util/page-config';
import { formatProfileName } from '@/util/profile';
import { useListReturnPosition } from '@/util/use-list-return-position';
import { reportCountsQueryOptions, reportListQueryOptions, toReportListRequest } from './api/report-query';
import {
  REPORT_EMPTY_COPY,
  REPORT_REASON_FILTER_LABELS,
  REPORT_REASON_LABELS,
  REPORT_TAB_LABELS,
  REPORT_TABS,
  REPORT_TARGET_TYPE_LABELS,
  REPORT_TARGET_TYPE_REQUEST_VALUES,
  REPORT_TARGET_TYPES,
  type ReportListParams,
  type ReportTab,
} from './type/report-ui';
import { ReportPeriodFilter, type ReportPeriodValue } from './ui/report-period-filter';
import { ReportStatusBadge } from './ui/report-status-badge';
import { formatReportTarget } from './util/report-format';
import { getReasonFilters, hasReasonFilter, useReportListSearchParams } from './util/list-search-params';
import type { ReportSearchCondition } from './util/list-search-params';

/** 서비스 운영 > 신고 관리 목록. 신고를 대상 단위로 묶어 보여 주고, 조건은 주소에 두어 상세에서 돌아와도 그대로다. */
export default function ReportsRoute() {
  const currentEmail = useAuthStore((state) => state.user?.email) ?? '';
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const selectedTabRef = useRef<HTMLButtonElement>(null);
  const { listParams, page, listSearch, setSearchParams } = useReportListSearchParams();
  const request = toReportListRequest(listParams, page);
  const listQueryOptions = reportListQueryOptions(currentEmail, request);
  // 생성 훅처럼 조회 결과에 조회 키를 붙여, 실패 때 이전 결과를 유지하는 useRetainedList가 쓸 수 있게 한다.
  const reportsQuery = Object.assign(useQuery(listQueryOptions), { queryKey: listQueryOptions.queryKey });
  const countsQuery = useQuery(reportCountsQueryOptions());
  const { data, hasError, isTransitioning, isShowingPrevious } = useRetainedList(reportsQuery, currentEmail);
  const reports = data?.items ?? [];
  const totalPages = data?.totalPages ?? 0;
  const reasonFilters = getReasonFilters(listParams.targetType);
  const hasCondition =
    listParams.keyword.trim() !== '' ||
    listParams.targetType !== 'all' ||
    listParams.reason !== 'all' ||
    listParams.period !== 'all';
  // 탭에 신고가 하나도 없으면 검색·필터가 있어도 '검색 결과 없음'이 아니라 빈 목록을 보인다.
  const tabTotal = countsQuery.data
    ? listParams.status === 'all'
      ? countsQuery.data.total
      : countsQuery.data[listParams.status]
    : undefined;
  const isNoResults = hasCondition && tabTotal !== 0;
  const isListShown = reportsQuery.isSuccess;
  const isPageOutOfRange = isListShown && !isTransitioning && page > Math.max(totalPages, 1);
  const saveReturnPosition = useListReturnPosition(
    `reports:${currentEmail}:${listSearch}`,
    isListShown && !isTransitioning
  );

  // 주소에 없는 페이지(예: ?page=99)가 들어오면 1페이지로 돌린다(변경 이력과 같은 처리).
  useEffect(() => {
    if (isPageOutOfRange) void setSearchParams({ page: null });
  }, [isPageOutOfRange, setSearchParams]);

  /** 탭·검색·필터·기간을 바꾸면 1페이지로 간다. */
  const handleChangeCondition = (condition: ReportSearchCondition) =>
    void setSearchParams({ ...condition, page: null });
  /** 대상 유형을 바꾼다. 고른 신고 사유가 그 유형에 없으면 '신고 사유 전체'로 되돌린다. */
  const handleChangeTargetType = (targetType: ReportListParams['targetType']) =>
    handleChangeCondition({
      targetType,
      ...(listParams.reason !== 'all' && !hasReasonFilter(targetType, listParams.reason) && { reason: null }),
    });
  /** 기간을 바꾼다. 직접 선택이 아니면 날짜는 주소에서 지운다. */
  const handleChangePeriod = ({ period, from, to }: ReportPeriodValue) =>
    handleChangeCondition({ period, from: from || null, to: to || null });
  /** 검색어·대상 유형·신고 사유·기간을 처음 값으로 되돌린다. 탭은 그대로 둔다. */
  const handleResetFilters = () => {
    searchInputRef.current?.focus({ preventScroll: true });
    handleChangeCondition({ keyword: null, targetType: null, reason: null, period: null, from: null, to: null });
  };
  const handleRetry = () => {
    selectedTabRef.current?.focus({ preventScroll: true });
    void reportsQuery.refetch();
  };
  const handleChangePage = (nextPage: number) => {
    if (isShowingPrevious || nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    void setSearchParams({ page: nextPage === 1 ? null : nextPage });
  };
  /** 지금 목록 조건을 상세 주소에 이어 붙여, 상세에서 목록으로 돌아올 때 쓴다. */
  const handleOpenReport = (id: number) => {
    if (isShowingPrevious) return;
    saveReturnPosition(id);
    void navigate({ pathname: `${PAGES.reports.path}/${id}`, search: listSearch });
  };

  return (
    <>
      <title>{formatDocumentTitle(PAGES.reports.title)}</title>
      <h1 className='text-kd-title-1'>{PAGES.reports.title}</h1>
      <Tabs
        value={listParams.status}
        onValueChange={(value) => handleChangeCondition({ status: value as ReportTab })}
        className='mt-6'
      >
        <TabsList aria-label='처리 상태' className='flex-wrap gap-x-6'>
          {REPORT_TABS.map((tab) => (
            <TabsTrigger key={tab} value={tab} ref={tab === listParams.status ? selectedTabRef : undefined}>
              {REPORT_TAB_LABELS[tab]}
              {countsQuery.data && (
                <span className='ml-1 font-semibold tabular-nums in-data-[state=active]:text-kd-primary'>
                  {formatCount(tab === 'all' ? countsQuery.data.total : countsQuery.data[tab])}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={listParams.status} forceMount asChild>
          <Card className='mt-4' aria-busy={reportsQuery.isFetching}>
            <div className='flex flex-wrap items-center gap-2 p-4'>
              <Input
                ref={searchInputRef}
                type='search'
                aria-label='검색'
                placeholder='신고 번호, 대상 ID, 사용자, 신고 내용 검색'
                maxLength={KEYWORD_MAX_LENGTH}
                className='w-72 max-[767px]:w-full'
                value={listParams.keyword}
                onChange={(event) => handleChangeCondition({ keyword: event.target.value })}
              />
              <Select
                value={listParams.targetType}
                onValueChange={(value) => handleChangeTargetType(value as ReportListParams['targetType'])}
              >
                <SelectTrigger aria-label='대상 유형' className='w-40'>
                  <SelectValue>
                    {listParams.targetType === 'all'
                      ? '대상 유형 전체'
                      : REPORT_TARGET_TYPE_LABELS[REPORT_TARGET_TYPE_REQUEST_VALUES[listParams.targetType]]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='all'>전체</SelectItem>
                  {REPORT_TARGET_TYPES.map((targetType) => (
                    <SelectItem key={targetType} value={targetType}>
                      {REPORT_TARGET_TYPE_LABELS[REPORT_TARGET_TYPE_REQUEST_VALUES[targetType]]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={listParams.reason}
                onValueChange={(value) => handleChangeCondition({ reason: value as ReportListParams['reason'] })}
              >
                <SelectTrigger aria-label='신고 사유' className='w-40'>
                  <SelectValue>
                    {listParams.reason === 'all' ? '신고 사유 전체' : REPORT_REASON_FILTER_LABELS[listParams.reason]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='all'>전체</SelectItem>
                  {reasonFilters.map((reason) => (
                    <SelectItem key={reason} value={reason}>
                      {REPORT_REASON_FILTER_LABELS[reason]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ReportPeriodFilter
                period={listParams.period}
                from={listParams.from}
                to={listParams.to}
                onChange={handleChangePeriod}
              />
              {hasCondition && (
                <Button variant='link' onClick={handleResetFilters}>
                  필터 초기화
                </Button>
              )}
              {data !== undefined && (
                <p role='status' className='ml-auto text-kd-sub text-kd-foreground-muted tabular-nums'>
                  {isTransitioning ? '조회 중…' : `총 ${formatCount(data.totalItems)}건`}
                </p>
              )}
            </div>
            {hasError && data && <RetainedListError onRetry={handleRetry} />}
            {reportsQuery.isPending && !data ? (
              <ListState kind='loading' />
            ) : reportsQuery.isError && !data ? (
              <ListState kind='error' onAction={handleRetry} />
            ) : isTransitioning && reports.length === 0 ? (
              <p
                role='status'
                className='flex min-h-48 items-center justify-center px-4 py-14 text-center text-kd-foreground-muted'
              >
                조건에 맞는 신고를 조회하고 있습니다.
              </p>
            ) : (
              <>
                <Table scrollLabel='신고 목록 가로 스크롤'>
                  <caption className='sr-only'>신고 목록</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className='w-kd-col-number'>신고 번호</TableHead>
                      <TableHead className='w-kd-col-status'>상태</TableHead>
                      <TableHead>대상 유형</TableHead>
                      <TableHead>신고 내용</TableHead>
                      <TableHead>주요 사유</TableHead>
                      <TableHead className='text-right'>신고 수</TableHead>
                      <TableHead>처리자</TableHead>
                      <TableHead
                        className='w-kd-col-time'
                        sort={listParams.sort === 'latest' ? 'descending' : 'ascending'}
                        onSort={() => handleChangeCondition({ sort: listParams.sort === 'latest' ? 'oldest' : null })}
                      >
                        마지막 신고일
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  {reports.length > 0 && (
                    <TableBody>
                      {reports.map((report) => (
                        <TableRow
                          key={report.id}
                          className='cursor-pointer'
                          onClick={() => handleOpenReport(report.id)}
                        >
                          <TableCell className='text-kd-foreground-muted tabular-nums'>#{report.id}</TableCell>
                          <TableCell>
                            <ReportStatusBadge status={report.status} />
                          </TableCell>
                          <TableCell>
                            <Badge>{REPORT_TARGET_TYPE_LABELS[report.targetType]}</Badge>
                          </TableCell>
                          <TableCell className='max-w-80'>
                            <button
                              type='button'
                              aria-disabled={isShowingPrevious}
                              data-list-item-id={report.id}
                              className='block max-w-full truncate rounded-kd-2 text-left font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kd-primary focus-visible:outline-solid'
                              onClick={(event) => {
                                event.stopPropagation();
                                handleOpenReport(report.id);
                              }}
                            >
                              {report.summary}
                            </button>
                            <p className='truncate text-kd-caption text-kd-foreground-muted tabular-nums'>
                              {formatReportTarget(report)}
                            </p>
                          </TableCell>
                          <TableCell>{REPORT_REASON_LABELS[report.mainReason]}</TableCell>
                          <TableCell className='text-right tabular-nums'>{formatCount(report.reportCount)}</TableCell>
                          <TableCell>
                            {report.handler ? (
                              formatProfileName(report.handler)
                            ) : (
                              <span className='text-kd-foreground-muted'>—</span>
                            )}
                          </TableCell>
                          <TableCell className='tabular-nums'>{formatDate(report.lastReportedAt, true)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  )}
                </Table>
                {/* 빈 목록·검색 결과 없음은 표 머리줄을 둔 채 그 아래 자리에 보인다(Figma 신고 목록 빈 상태). */}
                {reports.length === 0 &&
                  (isNoResults ? (
                    <ListState
                      kind='no-results'
                      icon={<SearchIcon strokeWidth={1.8} />}
                      title='검색 결과가 없어요'
                      description='검색어나 필터를 바꿔 다시 찾아보세요.'
                      onAction={handleResetFilters}
                    />
                  ) : (
                    <ListState
                      kind='empty'
                      icon={<InboxIcon strokeWidth={1.8} />}
                      {...REPORT_EMPTY_COPY[listParams.status]}
                    />
                  ))}
                {totalPages > 1 && (
                  <Pagination className='border-t border-kd-border p-4'>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          className='aria-disabled:cursor-not-allowed aria-disabled:text-kd-neutral-400'
                          aria-disabled={page <= 1 || isShowingPrevious}
                          onClick={() => handleChangePage(page - 1)}
                        />
                      </PaginationItem>
                      {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                        <PaginationItem key={pageNumber}>
                          <PaginationButton
                            isActive={pageNumber === page}
                            className='aria-disabled:cursor-not-allowed aria-disabled:text-kd-neutral-400'
                            aria-disabled={isShowingPrevious}
                            onClick={() => handleChangePage(pageNumber)}
                          >
                            {pageNumber}
                          </PaginationButton>
                        </PaginationItem>
                      ))}
                      <PaginationItem>
                        <PaginationNext
                          className='aria-disabled:cursor-not-allowed aria-disabled:text-kd-neutral-400'
                          aria-disabled={page >= totalPages || isShowingPrevious}
                          onClick={() => handleChangePage(page + 1)}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                )}
              </>
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
