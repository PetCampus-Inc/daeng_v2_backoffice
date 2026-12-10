import {
  createParser,
  createSerializer,
  parseAsStringLiteral,
  useQueryStates,
  type inferParserType,
  type Nullable,
} from 'nuqs';
import { parseAsDateText } from '@/util/date-text';
import { KEYWORD_MAX_LENGTH } from '@/util/keyword-max-length';
import {
  REPORT_PERIODS,
  REPORT_REASON_FILTER_REQUEST_VALUES,
  REPORT_REASON_FILTERS,
  REPORT_REASONS_BY_CATEGORY,
  REPORT_REASONS_BY_TARGET_TYPE,
  REPORT_SORTS,
  REPORT_TABS,
  REPORT_TARGET_TYPE_REQUEST_VALUES,
  REPORT_TARGET_TYPES,
  type ReportListParams,
  type ReportReasonFilter,
  type ReportTargetTypeUi,
} from '../type/report-ui';
import { isValidCustomPeriod } from './report-period';

/** 페이지 번호 주소 값. 1 이상의 안전한 10진 정수만 받고 `0`, `1e3`, `0x10`, 공백 등은 처음 값(1)으로 본다. */
const parseAsPage = createParser({
  parse: (value) => (/^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null),
  serialize: (value: number) => String(value),
});

/** 검색어 주소 값. 서버가 받는 최대 길이(100자)를 넘으면 처음 값('')으로 본다. */
const parseAsKeyword = createParser({
  parse: (value) => (value.length <= KEYWORD_MAX_LENGTH ? value : null),
  serialize: (value: string) => value,
});

/**
 * 목록 탭·검색·필터·기간·정렬·페이지는 주소에 둔다. 상세에서 뒤로 오거나 새로고침해도 그대로 복원되고,
 * 상세도 같은 값으로 이전·다음 신고를 정한다. 처음 값은 주소에서 지운다.
 */
const REPORT_LIST_SEARCH_PARAMS = {
  status: parseAsStringLiteral(REPORT_TABS).withDefault('received'),
  keyword: parseAsKeyword.withDefault(''),
  targetType: parseAsStringLiteral(['all', ...REPORT_TARGET_TYPES]).withDefault('all'),
  reason: parseAsStringLiteral(['all', ...REPORT_REASON_FILTERS]).withDefault('all'),
  period: parseAsStringLiteral(REPORT_PERIODS).withDefault('all'),
  from: parseAsDateText.withDefault(''),
  to: parseAsDateText.withDefault(''),
  sort: parseAsStringLiteral(REPORT_SORTS).withDefault('latest'),
  page: parseAsPage.withDefault(1),
};

/** 주소에 쓸 목록 조건. null이면 처음 값으로 지운다. */
export type ReportSearchCondition = Partial<Nullable<inferParserType<typeof REPORT_LIST_SEARCH_PARAMS>>>;

const serializeListSearchParams = createSerializer(REPORT_LIST_SEARCH_PARAMS);

/** 대상 유형에 이 신고 사유 분류가 있는지. 대상 유형 전체면 9개 분류가 모두 있다. */
export function hasReasonFilter(targetType: ReportTargetTypeUi | 'all', reason: ReportReasonFilter) {
  if (targetType === 'all') return true;
  const reasons = REPORT_REASONS_BY_TARGET_TYPE[REPORT_TARGET_TYPE_REQUEST_VALUES[targetType]];
  return REPORT_REASONS_BY_CATEGORY[REPORT_REASON_FILTER_REQUEST_VALUES[reason]].some((value) =>
    reasons.includes(value)
  );
}

/** 대상 유형에서 고를 수 있는 신고 사유 분류(명세 `ReportReasonCategory` 기준). */
export function getReasonFilters(targetType: ReportTargetTypeUi | 'all') {
  return REPORT_REASON_FILTERS.filter((reason) => hasReasonFilter(targetType, reason));
}

/**
 * 주소 값을 화면 조건으로 고친다. 대상 유형에 없는 신고 사유는 '전체'로, 직접 선택이 아닌 기간의 날짜는 비우고,
 * 쓸 수 없는 직접 선택(날짜 없음·시작일이 더 늦음·미래 종료일)은 전체 기간으로 본다.
 */
function toListParams(searchParams: Omit<inferParserType<typeof REPORT_LIST_SEARCH_PARAMS>, 'page'>): ReportListParams {
  const reason =
    searchParams.reason !== 'all' && hasReasonFilter(searchParams.targetType, searchParams.reason)
      ? searchParams.reason
      : 'all';
  const isCustom = searchParams.period === 'custom' && isValidCustomPeriod(searchParams.from, searchParams.to);
  const period = searchParams.period === 'custom' && !isCustom ? 'all' : searchParams.period;
  return {
    ...searchParams,
    reason,
    period,
    from: isCustom ? searchParams.from : '',
    to: isCustom ? searchParams.to : '',
  };
}

/**
 * 주소의 목록 조건을 읽고 바꾼다. 바꿀 때는 기록을 늘리지 않는다.
 * 상세로 넘길 조건은 고친 값으로 만든 `listSearch`(`?…`)를 쓴다.
 */
export function useReportListSearchParams() {
  const [searchParams, setSearchParams] = useQueryStates(REPORT_LIST_SEARCH_PARAMS, { history: 'replace' });
  const { page, ...rest } = searchParams;
  const listParams = toListParams(rest);
  return {
    listParams,
    page,
    listSearch: serializeListSearchParams({ ...listParams, page }),
    setSearchParams,
  };
}
