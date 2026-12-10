import { ChevronDownIcon } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/ui/atoms/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/atoms/table';
import { cn } from '@/util/cn';
import { formatCount } from '@/util/count-format';
import { formatDate } from '@/util/date-format';
import type { ReportDetail } from '../../type';
import { REPORT_REASON_LABELS } from '../../type/report-ui';
import { ReportStatusBadge } from '../../ui/report-status-badge';
import { formatUserName } from '../util/report-detail-format';

/**
 * ⑤ 전체 신고. 신고가 2건 이상일 때만 보인다(1건이면 신고된 내용 안에서 끝난다).
 * 사유가 2종류 이상이면 위에 사유별 건수를 두고, 상세 내용이 있는 행만 펼칠 수 있다.
 */
export function ReportEntries({ report }: { report: ReportDetail }) {
  const [expandedIds, setExpandedIds] = useState<number[]>([]);

  /** 행의 상세 내용을 펼치거나 접는다. */
  const handleToggleEntry = (id: number) =>
    setExpandedIds((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]));

  return (
    <Card>
      {/* 신고 상세 카드는 제목 아래 구분선 없이 제목과 내용 사이를 띄운다(Figma). */}
      <CardHeader className='border-b-0 pt-6 pb-0'>
        <CardTitle>전체 신고 {formatCount(report.reports.length)}건</CardTitle>
      </CardHeader>
      <CardContent className='flex flex-col gap-4 pt-4'>
        {report.reasonCounts.length > 1 && (
          <ul aria-label='사유별 건수' className='flex flex-wrap gap-2'>
            {report.reasonCounts.map(({ reason, count }) => (
              <li key={reason} className='flex gap-1.5 rounded-kd-2 bg-kd-surface px-2.5 py-1.5 text-kd-sub'>
                <span className='text-kd-foreground-muted'>{REPORT_REASON_LABELS[reason]}</span>
                <span className='font-bold tabular-nums'>{formatCount(count)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className='overflow-hidden rounded-kd-3 border border-kd-border'>
          <Table scrollLabel='전체 신고 가로 스크롤' className='min-w-160'>
            <caption className='sr-only'>전체 신고</caption>
            <TableHeader>
              <TableRow>
                <TableHead>신고자</TableHead>
                <TableHead>신고 사유</TableHead>
                <TableHead>접수일시</TableHead>
                <TableHead>처리 결과</TableHead>
                <TableHead>
                  <span className='sr-only'>상세 내용</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.reports.map((entry) => {
                const isExpanded = expandedIds.includes(entry.id);
                const detailId = `report-entry-detail-${entry.id}`;
                const reporterName = formatUserName(entry.reporterName);
                return (
                  <Fragment key={entry.id}>
                    <TableRow
                      className={cn(entry.detail && 'cursor-pointer')}
                      onClick={() => entry.detail && handleToggleEntry(entry.id)}
                    >
                      <TableCell className='max-w-32 truncate'>{reporterName}</TableCell>
                      <TableCell className='max-w-80 truncate'>{REPORT_REASON_LABELS[entry.reason]}</TableCell>
                      <TableCell className='text-kd-sub text-kd-foreground-muted tabular-nums'>
                        {formatDate(entry.reportedAt, true)}
                      </TableCell>
                      <TableCell>
                        <ReportStatusBadge status={entry.status} />
                      </TableCell>
                      <TableCell className='w-14 text-right'>
                        {entry.detail && (
                          <button
                            type='button'
                            aria-label={`${reporterName}님 신고 상세 내용 ${isExpanded ? '접기' : '펼치기'}`}
                            aria-expanded={isExpanded}
                            aria-controls={detailId}
                            className='inline-flex size-8 items-center justify-center rounded-kd-2 text-kd-foreground-muted outline-none hover:text-kd-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kd-primary focus-visible:outline-solid'
                            onClick={(event) => {
                              event.stopPropagation();
                              handleToggleEntry(entry.id);
                            }}
                          >
                            <ChevronDownIcon
                              aria-hidden
                              className={cn('size-4 transition-transform', isExpanded && 'rotate-180')}
                            />
                          </button>
                        )}
                      </TableCell>
                    </TableRow>
                    {entry.detail && isExpanded && (
                      <TableRow id={detailId} className='hover:bg-transparent'>
                        <TableCell
                          colSpan={5}
                          className='h-auto bg-kd-surface py-3 text-kd-sub whitespace-pre-wrap [overflow-wrap:anywhere]'
                        >
                          <span className='text-kd-foreground-muted'>상세 내용 · </span>
                          {entry.detail}
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
