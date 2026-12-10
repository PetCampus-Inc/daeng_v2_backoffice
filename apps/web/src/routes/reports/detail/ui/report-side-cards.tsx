import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/ui/atoms/card';
import { formatCount } from '@/util/count-format';
import { formatDate } from '@/util/date-format';
import { formatProfileName } from '@/util/profile';
import type { ReportAuthor, ReportDetail, ReportResult } from '../../type';
import { ReportTargetType } from '../../type/report-target-type';
import { REPORT_REASON_LABELS } from '../../type/report-ui';
import { REPORT_AUTHOR_CARD_TITLES, WITHDRAWN_USER_LABEL } from '../type/report-detail-ui';
import { formatActionResult } from '../util/report-detail-format';

/** 이름(캡션 회색)과 값(본문) 한 쌍. */
function InfoItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className='flex flex-col gap-0.5'>
      <dt className='text-kd-caption text-kd-foreground-muted'>{label}</dt>
      <dd className='text-kd-body [overflow-wrap:anywhere]'>{children}</dd>
    </div>
  );
}

/**
 * 처리 결과. 처리가 끝난 신고에서 처리하기 카드 자리에 둔다.
 * 조치·위반 사유·처리자·처리일시·메모와 결과 알림을 받은 사람을 보여 준다.
 */
export function ReportResultCard({ result, targetType }: { result: ReportResult; targetType: ReportTargetType }) {
  const authorLabel = targetType === ReportTargetType.NEIGHBOR_PROFILE ? '보호자' : '작성자';
  const notified = [
    result.notifiedReporterCount > 0 && `신고자 ${formatCount(result.notifiedReporterCount)}명`,
    result.isAuthorNotified && authorLabel,
  ].filter(Boolean);
  return (
    <Card>
      {/* 신고 상세 카드는 제목 아래 구분선 없이 제목과 내용 사이를 띄운다(Figma). */}
      <CardHeader className='border-b-0 pt-6 pb-0'>
        <CardTitle>처리 결과</CardTitle>
      </CardHeader>
      <CardContent className='pt-5'>
        <dl className='flex flex-col gap-4'>
          <InfoItem label='조치'>{formatActionResult(result)}</InfoItem>
          {result.violationReason && (
            <InfoItem label='위반 사유'>{REPORT_REASON_LABELS[result.violationReason]}</InfoItem>
          )}
          <InfoItem label='처리자'>{formatProfileName(result.handler)}</InfoItem>
          <InfoItem label='처리일시'>
            <span className='tabular-nums'>{formatDate(result.handledAt, true)}</span>
          </InfoItem>
          <InfoItem label='메모'>
            {result.memo ? (
              <span className='whitespace-pre-wrap'>{result.memo}</span>
            ) : (
              <span className='text-kd-foreground-muted'>메모 없음</span>
            )}
          </InfoItem>
          <InfoItem label='결과 알림'>{notified.length > 0 ? notified.join(' · ') : '보내지 않음'}</InfoItem>
        </dl>
      </CardContent>
    </Card>
  );
}

/**
 * ⑦ 작성자 카드. 이름·이메일과 이 사용자가 받은 신고 이력. 탈퇴한 작성자는 '탈퇴한 사용자'만 쓴다.
 * 제목은 리뷰 작성자·말풍선 작성자·보호자.
 */
export function ReportAuthorCard({
  author,
  targetType,
}: {
  author: ReportAuthor | null;
  targetType: ReportDetail['targetType'];
}) {
  return (
    <Card>
      <CardHeader className='border-b-0 pt-6 pb-0'>
        <CardTitle>{REPORT_AUTHOR_CARD_TITLES[targetType]}</CardTitle>
      </CardHeader>
      <CardContent className='pt-4'>
        {author ? (
          <dl className='flex flex-col gap-4'>
            <InfoItem label='사용자'>
              <span className='block font-medium'>{author.name}</span>
              <span className='block text-kd-sub text-kd-foreground-muted'>{author.email}</span>
            </InfoItem>
            <InfoItem label='이 사용자가 받은 신고 이력'>
              신고된 대상 <span className='font-bold tabular-nums'>{formatCount(author.reportedTargetCount)}</span>개
            </InfoItem>
          </dl>
        ) : (
          <p className='text-kd-body text-kd-foreground-muted'>{WITHDRAWN_USER_LABEL}</p>
        )}
      </CardContent>
    </Card>
  );
}
