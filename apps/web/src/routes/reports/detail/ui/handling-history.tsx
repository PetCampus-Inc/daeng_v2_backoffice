import { Card, CardContent, CardHeader, CardTitle } from '@/ui/atoms/card';
import { formatDate } from '@/util/date-format';
import type { ReportDetail } from '../../type';
import { formatHistory } from '../util/report-detail-format';

/**
 * ④ 처리 이력. 누가·언제·어떤 조치를 했는지 최신순으로 보여 주고,
 * 처리한 뒤 새 신고로 다시 접수되면 `조치 없음 → 접수`처럼 상태 변화로 남긴다. 처리 전이면 안내 한 줄.
 */
export function HandlingHistory({ histories }: { histories: ReportDetail['histories'] }) {
  return (
    <Card>
      {/* 신고 상세 카드는 제목 아래 구분선 없이 제목과 내용 사이를 띄운다(Figma). */}
      <CardHeader className='border-b-0 pt-6 pb-0'>
        <CardTitle>처리 이력</CardTitle>
      </CardHeader>
      <CardContent className='pt-4'>
        {histories.length === 0 ? (
          <p className='text-kd-body text-kd-foreground-muted'>아직 처리 이력이 없어요.</p>
        ) : (
          <ol className='flex flex-col gap-4'>
            {histories.map((history) => {
              const { title, description } = formatHistory(history);
              return (
                <li key={`${history.type}-${history.occurredAt}`} className='flex gap-3'>
                  <span aria-hidden className='mt-1.5 size-2 shrink-0 rounded-kd-full bg-kd-foreground-muted' />
                  <div className='flex min-w-0 flex-col gap-0.5 [overflow-wrap:anywhere]'>
                    <p className='text-kd-caption text-kd-foreground-muted tabular-nums'>
                      {formatDate(history.occurredAt, true)}
                    </p>
                    <p className='text-kd-body font-medium'>{title}</p>
                    {description && <p className='text-kd-sub text-kd-foreground-muted'>{description}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
