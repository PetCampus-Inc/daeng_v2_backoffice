import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
  type inferParserType,
  type Nullable,
} from 'nuqs';
import { parseAsDateText } from '@/util/date-text';
import { HISTORY_PERIODS, HISTORY_TARGET_TYPES, type HistoryListParams } from '../type/history-ui';

const HISTORY_LIST_SEARCH_PARAMS = {
  period: parseAsStringLiteral(HISTORY_PERIODS).withDefault('all'),
  from: parseAsDateText.withDefault(''),
  to: parseAsDateText.withDefault(''),
  actor: parseAsString.withDefault('all'),
  targetType: parseAsStringLiteral(['all', ...HISTORY_TARGET_TYPES]).withDefault('all'),
  page: parseAsInteger.withDefault(1),
};

/** 주소에 쓸 목록 조건. null이면 처음 값으로 지운다. */
export type HistorySearchCondition = Partial<
  Nullable<Omit<inferParserType<typeof HISTORY_LIST_SEARCH_PARAMS>, 'page'>>
>;

/**
 * 변경 이력 목록 조건·페이지를 주소에서 읽고 바꾼다. 바꿀 때는 기록을 늘리지 않는다.
 * 기간 전체면 주소에 남은 날짜는 쓰지 않는다.
 */
export function useHistoryListSearchParams() {
  const [searchParams, setSearchParams] = useQueryStates(HISTORY_LIST_SEARCH_PARAMS, { history: 'replace' });
  const { page, period, from, to, ...rest } = searchParams;
  const isCustom = period === 'custom';
  const listParams: HistoryListParams = {
    ...rest,
    period,
    from: isCustom ? from : '',
    to: isCustom ? to : '',
  };
  return { listParams, page: Math.max(page, 1), setSearchParams };
}
