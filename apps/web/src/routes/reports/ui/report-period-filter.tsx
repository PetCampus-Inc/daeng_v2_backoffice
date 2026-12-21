import { useState } from 'react';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { ko } from 'react-day-picker/locale';

import { Button } from '@/ui/atoms/button';
import { Calendar } from '@/ui/atoms/calendar';
import { controlClassName } from '@/ui/atoms/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/atoms/popover';
import { cn } from '@/util/cn';
import { REPORT_PERIOD_LABELS, REPORT_PERIODS, type ReportPeriod } from '../type/report-ui';
import { formatPeriodLabel, fromCalendarDate, getKstToday, toCalendarDate } from '../util/report-period';

/** 고른 기간. 날짜는 직접 선택일 때만 KST `YYYY-MM-DD`이고, 그 밖에는 ''. */
export type ReportPeriodValue = { period: ReportPeriod; from: string; to: string };

type ReportPeriodFilterProps = ReportPeriodValue & { onChange: (value: ReportPeriodValue) => void };

/**
 * 기간 선택 드롭다운. 전체 기간·오늘·최근 7일·최근 30일·직접 선택 중 고르고, 직접 선택은 달력에서 시작일~종료일을
 * 고른다(종료일은 오늘까지). 고르면 버튼 글자가 그 기간으로 바뀐다.
 */
export function ReportPeriodFilter({ period, from, to, onChange }: ReportPeriodFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPickingDates, setIsPickingDates] = useState(false);
  const [draftRange, setDraftRange] = useState<DateRange | undefined>();
  const label = formatPeriodLabel(period, from, to);
  const today = toCalendarDate(getKstToday());

  /** 팝오버를 열고 닫는다. 닫으면 다음에 열 때 선택지 목록부터 보인다. */
  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (!open) setIsPickingDates(false);
  };
  /** 선택지를 고른다. 직접 선택은 달력으로 넘어가고, 나머지는 바로 적용한다. */
  const handleSelectPeriod = (nextPeriod: ReportPeriod) => {
    if (nextPeriod === 'custom') {
      setDraftRange(period === 'custom' ? { from: toCalendarDate(from), to: toCalendarDate(to) } : undefined);
      setIsPickingDates(true);
      return;
    }
    handleOpenChange(false);
    if (nextPeriod !== period) onChange({ period: nextPeriod, from: '', to: '' });
  };
  /** 달력에서 고른 범위를 적용한다. 하루만 골랐으면 그날 하루다. */
  const handleApplyDates = () => {
    if (!draftRange?.from) return;
    handleOpenChange(false);
    onChange({
      period: 'custom',
      from: fromCalendarDate(draftRange.from),
      to: fromCalendarDate(draftRange.to ?? draftRange.from),
    });
  };

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type='button'
          aria-label={`기간 ${label}`}
          className={cn(
            controlClassName,
            'flex h-kd-control items-center gap-2 px-3 whitespace-nowrap tabular-nums hover:border-kd-neutral-300'
          )}
        >
          {label}
          <ChevronDownIcon aria-hidden className='size-4 shrink-0 text-kd-foreground-muted' />
        </button>
      </PopoverTrigger>
      <PopoverContent align='start' sideOffset={4} className='w-auto! rounded-kd-2'>
        {isPickingDates ? (
          <div role='group' aria-label='기간 직접 선택'>
            <Calendar
              autoFocus
              mode='range'
              locale={ko}
              numberOfMonths={1}
              defaultMonth={draftRange?.from ?? today}
              endMonth={today}
              disabled={{ after: today }}
              selected={draftRange}
              onSelect={setDraftRange}
            />
            <div className='flex justify-end gap-2 border-t border-kd-border p-3'>
              <Button variant='outline' size='sm' onClick={() => setIsPickingDates(false)}>
                취소
              </Button>
              <Button size='sm' disabled={!draftRange?.from} onClick={handleApplyDates}>
                기간 적용
              </Button>
            </div>
          </div>
        ) : (
          <ul aria-label='기간' className='flex min-w-kd-menu flex-col p-1'>
            {REPORT_PERIODS.map((value) => (
              <li key={value}>
                <button
                  type='button'
                  aria-pressed={value === period}
                  autoFocus={value === period}
                  className='relative flex h-kd-menu-item w-full items-center rounded-kd-2 pr-8 pl-3 text-left text-kd-body whitespace-nowrap outline-none hover:bg-kd-surface focus-visible:bg-kd-surface'
                  onClick={() => handleSelectPeriod(value)}
                >
                  {REPORT_PERIOD_LABELS[value]}
                  {value === period && <CheckIcon aria-hidden className='absolute right-3 size-4' />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
