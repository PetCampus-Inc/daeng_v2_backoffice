import { TriangleAlertIcon } from 'lucide-react';
import { REPORT_HANDLE_IRREVERSIBLE_WARNING } from '../type/report-detail-ui';

type HandleConfirmSummaryProps = {
  /** 고른 위반 사유 글자. 조치 없음이면 `null`이라 줄을 빼고 보여 준다. */
  violationReason: string | null;
  /** 결과 알림 글자. 예: '신고자 3명 · 작성자 1명 (알림함, 푸시 없음)'. */
  notification: string;
};

/** 처리 확인창 본문. 위반 사유·결과 알림 요약 상자와 되돌릴 수 없다는 경고를 보여 준다. */
export function HandleConfirmSummary({ violationReason, notification }: HandleConfirmSummaryProps) {
  const rows = [
    violationReason !== null && { label: '위반 사유', value: violationReason },
    { label: '결과 알림', value: notification },
  ].filter((row) => row !== false);
  return (
    <div className='flex flex-col gap-3'>
      <dl className='flex flex-col gap-2 rounded-kd-3 bg-kd-surface px-4 py-3'>
        {rows.map(({ label, value }) => (
          <div key={label} className='flex items-baseline gap-3'>
            <dt className='w-18 shrink-0 text-kd-caption text-kd-foreground-muted'>{label}</dt>
            <dd className='min-w-0 text-kd-sub text-kd-foreground [overflow-wrap:anywhere]'>{value}</dd>
          </div>
        ))}
      </dl>
      <p className='flex items-center gap-1.5 text-kd-sub text-kd-error-foreground'>
        <TriangleAlertIcon aria-hidden className='size-4 shrink-0' />
        {REPORT_HANDLE_IRREVERSIBLE_WARNING}
      </p>
    </div>
  );
}
