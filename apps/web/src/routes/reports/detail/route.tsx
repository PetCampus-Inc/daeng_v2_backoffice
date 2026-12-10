import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { useEffect, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuthStore } from '@/store/auth';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/ui/atoms/breadcrumb';
import { Button } from '@/ui/atoms/button';
import { Card } from '@/ui/atoms/card';
import { ListState } from '@/ui/molecules/list-state';
import { formatDocumentTitle, PAGES } from '@/util/page-config';
import { reportAdjacentQueryOptions, reportDetailQueryOptions, toReportFilterRequest } from '../api/report-query';
import { ReportStatus } from '../type/report-status';
import { ReportStatusBadge } from '../ui/report-status-badge';
import { useReportListSearchParams } from '../util/list-search-params';
import { HandleReportForm } from './ui/handle-report-form';
import { HandlingHistory } from './ui/handling-history';
import { ReportEntries } from './ui/report-entries';
import { ReportAuthorCard, ReportResultCard } from './ui/report-side-cards';
import { ReportedContent } from './ui/reported-content';
import { formatReportTargetPath, formatReportTitle, formatTargetState } from './util/report-detail-format';

/** 상세 대상 없음. 본문 자리에 '페이지를 찾을 수 없습니다.' + [목록으로]. */
function ReportNotFound() {
  return (
    <>
      <title>{formatDocumentTitle('페이지를 찾을 수 없음')}</title>
      <Card>
        <ListState kind='missing' listPath={PAGES.reports.path} />
      </Card>
    </>
  );
}

/**
 * 신고 상세. 주소의 번호가 숫자만이 아니거나(`1e3`, `0x10`, 앞 공백 등) 0이거나 안전한 정수 범위를 넘으면
 * 요청 없이 없는 신고로 본다.
 */
export default function ReportDetailRoute() {
  const { reportId = '' } = useParams();
  const id = Number(reportId);
  if (!/^\d+$/.test(reportId) || !Number.isSafeInteger(id) || id < 1) return <ReportNotFound />;
  // 다른 신고로 옮기면 고르던 조치·메모를 새로 시작한다.
  return <ReportDetailContent key={reportId} id={id} />;
}

/** 신고 한 건의 머리·신고된 내용·처리 이력·전체 신고와 오른쪽 처리하기(또는 처리 결과)·작성자. */
function ReportDetailContent({ id }: { id: number }) {
  const currentEmail = useAuthStore((state) => state.user?.email) ?? '';
  const navigate = useNavigate();
  const { listParams, listSearch } = useReportListSearchParams();
  const reportQuery = useQuery(reportDetailQueryOptions(currentEmail, id));
  const adjacentRequest = toReportFilterRequest(listParams);
  const adjacentQuery = useQuery({
    ...reportAdjacentQueryOptions(currentEmail, id, adjacentRequest),
    enabled: reportQuery.isSuccess,
  });
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shouldFocusAfterRetryRef = useRef(false);
  useEffect(() => {
    if (shouldFocusAfterRetryRef.current && reportQuery.isSuccess) {
      shouldFocusAfterRetryRef.current = false;
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [reportQuery.isSuccess]);

  /** 같은 목록 조건(탭·필터·정렬)을 유지한 채 앞뒤 신고로 옮긴다. 기록은 교체한다. */
  const handleMoveReport = (targetId: number) =>
    navigate({ pathname: `${PAGES.reports.path}/${targetId}`, search: listSearch }, { replace: true });

  if (reportQuery.isPending) {
    return (
      <Card>
        <ListState kind='loading' />
      </Card>
    );
  }
  if (reportQuery.isError) {
    return axios.isAxiosError(reportQuery.error) && reportQuery.error.response?.status === 404 ? (
      <ReportNotFound />
    ) : (
      <Card>
        <ListState
          kind='error'
          onAction={() => {
            shouldFocusAfterRetryRef.current = true;
            void reportQuery.refetch();
          }}
        />
      </Card>
    );
  }

  const report = reportQuery.data;
  const title = formatReportTitle(report);
  const prevId = adjacentQuery.data?.prevId ?? null;
  const nextId = adjacentQuery.data?.nextId ?? null;

  return (
    <>
      <title>{formatDocumentTitle(title)}</title>
      <div className='mb-2 flex flex-wrap items-center justify-between gap-2'>
        <Breadcrumb className='mb-0'>
          <BreadcrumbList>
            <BreadcrumbItem>서비스 운영</BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to={{ pathname: PAGES.reports.path, search: listSearch }}>{PAGES.reports.title}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{formatReportTargetPath(report)}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className='flex gap-2'>
          <Button
            variant='outline'
            size='sm'
            disabled={prevId === null}
            onClick={() => prevId !== null && handleMoveReport(prevId)}
          >
            ‹ 이전 신고
          </Button>
          <Button
            variant='outline'
            size='sm'
            disabled={nextId === null}
            onClick={() => nextId !== null && handleMoveReport(nextId)}
          >
            다음 신고 ›
          </Button>
        </div>
      </div>
      {/* 제목은 한 줄을 다 쓰고, 그 아래 줄에 상태 배지와 대상 현재 상태를 나란히 둔다(Figma). */}
      <h1 ref={headingRef} tabIndex={-1} className='min-w-0 text-kd-title-1 outline-none [overflow-wrap:anywhere]'>
        {title}
      </h1>
      <div className='mt-2 flex flex-wrap items-center gap-2'>
        <ReportStatusBadge status={report.status} />
        <p className='text-kd-body text-kd-foreground-muted'>{formatTargetState(report)}</p>
      </div>
      {/* 상세 2열: 왼쪽 1fr + 오른쪽 320(design.md 2장). 1199px 이하 한 열 */}
      <div className='mt-6 grid grid-cols-[minmax(0,1fr)_320px] items-start gap-6 max-[1199px]:grid-cols-1'>
        <div className='flex min-w-0 flex-col gap-6'>
          <ReportedContent report={report} />
          <HandlingHistory histories={report.histories} />
          {report.reports.length > 1 && <ReportEntries report={report} />}
        </div>
        <div className='flex min-w-0 flex-col gap-6'>
          {report.status === ReportStatus.RECEIVED ? (
            // 다시 읽은 뒤 고를 수 있는 조치가 바뀌면 고르던 값을 새로 시작한다.
            <HandleReportForm key={report.availableActions.join()} report={report} />
          ) : (
            report.result && <ReportResultCard result={report.result} targetType={report.targetType} />
          )}
          <ReportAuthorCard author={report.author} targetType={report.targetType} />
        </div>
      </div>
    </>
  );
}
