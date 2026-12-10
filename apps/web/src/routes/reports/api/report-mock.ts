/**
 * 신고 API를 연결하기 전까지 서버 대신 답하는 가짜 조회 함수와 데이터.
 * 함수 이름·인자·응답 모양은 생성 훅 파일(`use-reports.ts`)의 `listReports`·`getReportCounts`와 같다.
 * API를 연결할 때는 `report-query.ts`가 이 파일 대신 `use-reports.ts`에서 두 함수를 가져오게 바꾸고 이 파일을 지운다.
 */
import { JobRole } from '@/type/job-role';
import type { ListReportsParams, ReportCounts, ReportHandler, ReportSummary, ReportSummaryPage } from '../type';
import { ReportReason } from '../type/report-reason';
import { ReportStatus } from '../type/report-status';
import { ReportTargetType } from '../type/report-target-type';
import { REPORT_REASONS_BY_CATEGORY } from '../type/report-ui';
import { toKstDateText } from '../util/report-period';

/** 로딩 상태가 보이도록 넣는 응답 지연(ms). */
const MOCK_DELAY_MS = 400;

/** 신고 1건(앱에서 들어온 원본). 사유·접수 시각으로 필터·기간을 거른다. */
type MockReportEntry = { reporterName: string; reason: ReportReason; reportedAt: string };

/** 신고 대상 1개. 목록 한 행의 재료이며, 주요 사유·신고 수·마지막 신고일은 신고 원본에서 계산한다. */
type MockReportTarget = Omit<ReportSummary, 'mainReason' | 'reportCount' | 'lastReportedAt'> & {
  authorName: string;
  entries: MockReportEntry[];
};

const KIM: ReportHandler = { id: 1, displayName: '김운영', jobRole: JobRole.PM };
const LEE: ReportHandler = { id: 2, displayName: '이민지', jobRole: JobRole.UX_UI };
const PARK: ReportHandler = { id: 3, displayName: '박서버', jobRole: JobRole.BE };

/** 대상 10개(접수 4 · 조치 완료 3 · 조치 없음 3). #10~#7은 Figma '신고 목록 · 접수 탭' 행과 같다. 시각은 KST로 적었다. */
const MOCK_REPORT_TARGETS: MockReportTarget[] = [
  {
    id: 10,
    status: ReportStatus.RECEIVED,
    targetType: ReportTargetType.REVIEW,
    targetId: 88213,
    targetName: '해피독 유치원',
    summary: '선생님들이 너무 불친절하고 강아지를 방치하는 것 같아요. 여기는 절대 보내지 마세요',
    handler: null,
    authorName: '정하늘',
    entries: [
      {
        reporterName: '김보호',
        reason: ReportReason.ABUSIVE_OR_DISCRIMINATORY,
        reportedAt: '2026-12-07T18:42:00+09:00',
      },
      {
        reporterName: '최원장',
        reason: ReportReason.ABUSIVE_OR_DISCRIMINATORY,
        reportedAt: '2026-12-06T10:15:00+09:00',
      },
      { reporterName: '한지우', reason: ReportReason.FALSE_OR_MALICIOUS, reportedAt: '2026-12-05T20:03:00+09:00' },
    ],
  },
  {
    id: 9,
    status: ReportStatus.RECEIVED,
    targetType: ReportTargetType.NEIGHBOR_BUBBLE,
    targetId: 20518,
    targetName: '몽실이',
    summary: '망원 한강공원 3번 출입구 7시에 봐요',
    handler: null,
    authorName: '오세린',
    entries: [
      { reporterName: '윤다은', reason: ReportReason.BUBBLE_PERSONAL_INFO, reportedAt: '2026-12-07T16:10:00+09:00' },
      { reporterName: '강민호', reason: ReportReason.BUBBLE_PERSONAL_INFO, reportedAt: '2026-12-07T09:30:00+09:00' },
    ],
  },
  {
    id: 8,
    status: ReportStatus.RECEIVED,
    targetType: ReportTargetType.NEIGHBOR_PROFILE,
    targetId: 10342,
    targetName: '보리',
    summary: '보리 · 3살',
    handler: null,
    authorName: '서지안',
    entries: [
      { reporterName: '임하린', reason: ReportReason.PROFILE_SEXUAL_PHOTO, reportedAt: '2026-12-06T21:05:00+09:00' },
    ],
  },
  {
    id: 7,
    status: ReportStatus.RECEIVED,
    targetType: ReportTargetType.REVIEW,
    targetId: 88107,
    targetName: '멍멍스쿨',
    summary: '근처 다른 유치원이 훨씬 저렴하고 시설도 좋아요. 상담은 프로필 링크로 주세요',
    handler: null,
    authorName: '문태오',
    entries: [{ reporterName: '배수아', reason: ReportReason.ADVERTISEMENT, reportedAt: '2026-12-05T11:30:00+09:00' }],
  },
  {
    id: 6,
    status: ReportStatus.ACTION_TAKEN,
    targetType: ReportTargetType.NEIGHBOR_BUBBLE,
    targetId: 20311,
    targetName: '초코',
    summary: '오늘 저녁 산책 같이 하실 분 연락 주세요 010-1234-5678',
    handler: KIM,
    authorName: '장유나',
    entries: [
      { reporterName: '김보호', reason: ReportReason.BUBBLE_PERSONAL_INFO, reportedAt: '2026-11-28T14:20:00+09:00' },
      { reporterName: '홍도윤', reason: ReportReason.BUBBLE_AD, reportedAt: '2026-11-28T13:05:00+09:00' },
    ],
  },
  {
    id: 5,
    status: ReportStatus.NO_ACTION,
    targetType: ReportTargetType.REVIEW,
    targetId: 87950,
    targetName: '바우하우스 유치원',
    summary: '하원 시간이 자주 늦어져서 조금 아쉬웠어요',
    handler: LEE,
    authorName: '신예준',
    entries: [
      { reporterName: '최원장', reason: ReportReason.FALSE_OR_MALICIOUS, reportedAt: '2026-11-25T19:40:00+09:00' },
    ],
  },
  {
    id: 4,
    status: ReportStatus.ACTION_TAKEN,
    targetType: ReportTargetType.NEIGHBOR_PROFILE,
    targetId: 10211,
    targetName: '두부',
    summary: '두부 · 2살',
    handler: KIM,
    authorName: '권나래',
    entries: [
      { reporterName: '윤다은', reason: ReportReason.PROFILE_ABUSIVE_NAME, reportedAt: '2026-11-20T08:10:00+09:00' },
      { reporterName: '한지우', reason: ReportReason.PROFILE_UNRELATED_PHOTO, reportedAt: '2026-11-19T22:00:00+09:00' },
      { reporterName: '강민호', reason: ReportReason.PROFILE_ABUSIVE_NAME, reportedAt: '2026-11-18T12:00:00+09:00' },
    ],
  },
  {
    id: 3,
    status: ReportStatus.NO_ACTION,
    targetType: ReportTargetType.NEIGHBOR_BUBBLE,
    targetId: 20107,
    targetName: '콩이',
    summary: '같이 산책해요 같이 산책해요 같이 산책해요',
    handler: PARK,
    authorName: '조하윤',
    entries: [
      { reporterName: '배수아', reason: ReportReason.BUBBLE_REPEATED, reportedAt: '2026-11-12T17:25:00+09:00' },
    ],
  },
  {
    id: 2,
    status: ReportStatus.ACTION_TAKEN,
    targetType: ReportTargetType.REVIEW,
    targetId: 87702,
    targetName: '튼튼 애견유치원',
    summary: '사진은 다른 블로그에서 가져왔어요 출처는 따로 적지 않을게요',
    handler: LEE,
    authorName: '남궁별',
    entries: [
      { reporterName: '임하린', reason: ReportReason.COPYRIGHT_INFRINGEMENT, reportedAt: '2026-11-03T10:00:00+09:00' },
      { reporterName: '홍도윤', reason: ReportReason.REPETITIVE, reportedAt: '2026-11-02T09:20:00+09:00' },
    ],
  },
  {
    id: 1,
    status: ReportStatus.NO_ACTION,
    targetType: ReportTargetType.NEIGHBOR_PROFILE,
    targetId: 10055,
    targetName: '하루',
    summary: '하루 · 5살',
    handler: KIM,
    authorName: '유채원',
    entries: [{ reporterName: '김보호', reason: ReportReason.PROFILE_OTHER, reportedAt: '2026-10-20T15:45:00+09:00' }],
  },
];

/** 화면에 보이는 대상 ID 접두어(명세 `ReportSummary.targetId`). */
const TARGET_ID_PREFIXES: Record<ReportTargetType, string> = {
  [ReportTargetType.REVIEW]: 'R-',
  [ReportTargetType.NEIGHBOR_BUBBLE]: 'B-',
  [ReportTargetType.NEIGHBOR_PROFILE]: 'D-',
};

/** 짧게 기다린다. 로딩 상태를 보이게 하려는 용도다. */
const wait = () => new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));

/**
 * 검색어가 대상에 걸리는지(부분 일치, 대소문자 무시). 신고 번호(`#10`), 대상 ID(`R-88213`), 신고자·작성자 이름,
 * 신고된 글(리뷰 본문, 말풍선 내용, 강아지 이름)을 찾는다.
 */
const isKeywordMatch = (target: MockReportTarget, keyword: string) => {
  const fields = [
    `#${target.id}`,
    `${TARGET_ID_PREFIXES[target.targetType]}${target.targetId}`,
    target.summary,
    target.authorName,
    ...target.entries.map((entry) => entry.reporterName),
    target.targetType === ReportTargetType.REVIEW ? '' : target.targetName,
  ];
  const needle = keyword.toLowerCase();
  return fields.some((field) => field.toLowerCase().includes(needle));
};

/** 가장 많이 들어온 사유. 동점이면 그중 가장 최근에 들어온 사유(명세 `ReportSummary.mainReason`). */
const getMainReason = (entries: MockReportEntry[]) => {
  const counts = new Map<ReportReason, { count: number; latest: string }>();
  for (const entry of entries) {
    const current = counts.get(entry.reason) ?? { count: 0, latest: '' };
    const reportedAt = new Date(entry.reportedAt).toISOString();
    counts.set(entry.reason, {
      count: current.count + 1,
      latest: reportedAt > current.latest ? reportedAt : current.latest,
    });
  }
  return [...counts.entries()].sort(
    ([, left], [, right]) => right.count - left.count || right.latest.localeCompare(left.latest)
  )[0][0];
};

/** 대상을 목록 한 행으로 바꾼다. 시각은 서버처럼 UTC ISO 문자열로 준다. */
const toReportSummary = ({ entries, authorName: _authorName, ...target }: MockReportTarget): ReportSummary => ({
  ...target,
  mainReason: getMainReason(entries),
  reportCount: entries.length,
  lastReportedAt: new Date(Math.max(...entries.map((entry) => new Date(entry.reportedAt).getTime()))).toISOString(),
});

/**
 * `GET /reports` 대신 답한다. 검색·상태·대상 유형·사유 분류·기간(신고가 1건이라도 들어온 대상)을 함께 걸러
 * 마지막 신고일 최신순(같으면 신고 번호 내림차순)으로 한 페이지를 준다.
 */
export const listReports = async (params: ListReportsParams = {}): Promise<ReportSummaryPage> => {
  await wait();
  const keyword = params.keyword?.trim() ?? '';
  const categoryReasons = params.reasonCategory ? REPORT_REASONS_BY_CATEGORY[params.reasonCategory] : undefined;
  const items = MOCK_REPORT_TARGETS.filter((target) => {
    if (params.status && target.status !== params.status) return false;
    if (params.targetType && target.targetType !== params.targetType) return false;
    if (keyword && !isKeywordMatch(target, keyword)) return false;
    if (categoryReasons && !target.entries.some((entry) => categoryReasons.includes(entry.reason))) return false;
    if (params.from || params.to) {
      const isInPeriod = target.entries.some((entry) => {
        const date = toKstDateText(entry.reportedAt);
        return (!params.from || date >= params.from) && (!params.to || date <= params.to);
      });
      if (!isInPeriod) return false;
    }
    return true;
  })
    .map(toReportSummary)
    .sort((left, right) => right.lastReportedAt.localeCompare(left.lastReportedAt) || right.id - left.id);
  const page = params.page ?? 1;
  const size = params.size ?? 20;
  return {
    page,
    size,
    totalItems: items.length,
    totalPages: Math.ceil(items.length / size),
    items: items.slice((page - 1) * size, page * size),
  };
};

/** `GET /reports/counts` 대신 답한다. 상태별 신고 대상 수이며 검색·필터는 적용하지 않는다. */
export const getReportCounts = async (): Promise<ReportCounts> => {
  await wait();
  const countByStatus = (status: ReportStatus) =>
    MOCK_REPORT_TARGETS.filter((target) => target.status === status).length;
  return {
    received: countByStatus(ReportStatus.RECEIVED),
    actionTaken: countByStatus(ReportStatus.ACTION_TAKEN),
    noAction: countByStatus(ReportStatus.NO_ACTION),
    total: MOCK_REPORT_TARGETS.length,
  };
};
