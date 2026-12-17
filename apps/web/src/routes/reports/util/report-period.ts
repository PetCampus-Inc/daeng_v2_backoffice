import { isDateText } from '@/util/date-text';
import { REPORT_PERIOD_LABELS, type ReportPeriod } from '../type/report-ui';

const KST_DATE_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 시각을 KST 날짜 `YYYY-MM-DD`로 바꾼다. */
export function toKstDateText(value: Date | string) {
  return KST_DATE_FORMAT.format(typeof value === 'string' ? new Date(value) : value);
}

/** 오늘(KST) `YYYY-MM-DD`. */
export function getKstToday() {
  return toKstDateText(new Date());
}

/** `YYYY-MM-DD`에서 날짜 수만큼 앞뒤로 옮긴다. */
function addDays(dateText: string, days: number) {
  const date = new Date(`${dateText}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * 직접 선택한 기간이 쓸 수 있는지. 두 날짜가 모두 있고, 시작일이 종료일보다 늦지 않고, 종료일이 오늘(KST)을 넘지 않아야 한다.
 */
export function isValidCustomPeriod(from: string, to: string, today = getKstToday()) {
  return isDateText(from) && isDateText(to) && from <= to && to <= today;
}

/**
 * 기간 선택지를 서버에 보낼 날짜 범위(KST, 양 끝 포함)로 바꾼다. 전체 기간은 범위가 없다.
 * 최근 7일·30일은 오늘을 포함해 7일·30일이다.
 */
export function toPeriodRange(period: ReportPeriod, from: string, to: string, today = getKstToday()) {
  switch (period) {
    case 'today':
      return { from: today, to: today };
    case 'last7Days':
      return { from: addDays(today, -6), to: today };
    case 'last30Days':
      return { from: addDays(today, -29), to: today };
    case 'custom':
      return { from, to };
    default:
      return { from: undefined, to: undefined };
  }
}

/** `YYYY-MM-DD`를 `YYYY. MM. DD`로 쓴다. */
const formatDotDate = (dateText: string) => dateText.replaceAll('-', '. ');

/**
 * 기간 버튼 글자. 전체 기간이면 '기간 선택', 직접 선택이면 `2026. 12. 01 ~ 12. 07`(해가 다르면 종료일에도 연도),
 * 나머지는 선택지 이름이다.
 */
export function formatPeriodLabel(period: ReportPeriod, from: string, to: string) {
  if (period === 'all') return '기간 선택';
  if (period !== 'custom') return REPORT_PERIOD_LABELS[period];
  const end = from.slice(0, 4) === to.slice(0, 4) ? formatDotDate(to).slice(6) : formatDotDate(to);
  return `${formatDotDate(from)} ~ ${end}`;
}

/** 달력이 쓰는 날짜(브라우저 시간대의 그날 0시)를 `YYYY-MM-DD`로 바꾼다. */
export function fromCalendarDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** `YYYY-MM-DD`를 달력이 쓰는 날짜(브라우저 시간대의 그날 0시)로 바꾼다. */
export function toCalendarDate(dateText: string) {
  const [year, month, day] = dateText.split('-').map(Number);
  return new Date(year, month - 1, day);
}
