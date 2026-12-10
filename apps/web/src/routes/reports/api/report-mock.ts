/**
 * 신고 API를 연결하기 전까지 서버 대신 답하는 가짜 조회·처리 함수와 데이터.
 * 함수 이름·인자·응답 모양은 생성 훅 파일(`use-reports.ts`)의 `listReports`·`getReportCounts`·`getReport`·
 * `getAdjacentReports`·`handleReport`와 같다.
 * API를 연결할 때는 `report-query.ts`가 이 파일 대신 `use-reports.ts`에서 함수를 가져오게 바꾸고 이 파일을 지운다.
 */
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { useAuthStore } from '@/store/auth';
import { JobRole } from '@/type/job-role';
import { SortParameter } from '@/type/sort-parameter';
import type {
  HandleReportRequest,
  ReportAdjacent,
  ReportBubbleSnapshot,
  ReportCounts,
  ReportDetail,
  ReportHandler,
  ReportProfileSnapshot,
  ReportReasonCount,
  ReportReviewSnapshot,
  ReportSummary,
  ReportSummaryPage,
} from '../type';
import { ReportAction } from '../type/report-action';
import { ReportConflictErrorCode } from '../type/report-conflict-error-code';
import { ReportHandledHistoryNoActionReason } from '../type/report-handled-history-no-action-reason';
import { ReportHandledHistoryType } from '../type/report-handled-history-type';
import { ReportNotFoundErrorCode } from '../type/report-not-found-error-code';
import { ReportProfileSnapshotPetGender } from '../type/report-profile-snapshot-pet-gender';
import { ReportReason } from '../type/report-reason';
import { ReportReopenedHistoryPreviousStatus } from '../type/report-reopened-history-previous-status';
import { ReportReopenedHistoryType } from '../type/report-reopened-history-type';
import { ReportStatus } from '../type/report-status';
import { ReportTargetState } from '../type/report-target-state';
import { ReportTargetType } from '../type/report-target-type';
import { REPORT_REASONS_BY_CATEGORY, type ReportFilterRequest, type ReportListRequest } from '../type/report-ui';
import { toKstDateText } from '../util/report-period';

/** 로딩 상태가 보이도록 넣는 응답 지연(ms). */
const MOCK_DELAY_MS = 400;

/** 신고 1건(앱에서 들어온 원본). 사유·접수 시각으로 필터·기간을 거르고, 상태는 이 신고의 처리 결과다. */
type MockReportEntry = {
  id: number;
  reporterName: string;
  reason: ReportReason;
  detail: string | null;
  reportedAt: string;
  status: ReportStatus;
};

/** 상세에만 쓰는 대상 정보. 작성자 이메일이 `null`이면 탈퇴한 작성자다. */
type MockReportTargetDetail = Pick<
  ReportDetail,
  'targetState' | 'hiddenReporterCount' | 'snapshot' | 'modifiedAt' | 'isModifiedAfterReport' | 'histories' | 'result'
> & { authorEmail: string | null; authorReportedTargetCount: number };

/** 신고 대상 1개. 목록 한 행과 상세의 재료이며, 주요 사유·신고 수·마지막 신고일은 신고 원본에서 계산한다. */
type MockReportTarget = Omit<ReportSummary, 'mainReason' | 'reportCount' | 'lastReportedAt'> & {
  authorName: string;
  entries: MockReportEntry[];
  detail: MockReportTargetDetail;
};

const KIM: ReportHandler = { id: 1, displayName: '김운영', jobRole: JobRole.PM };
const LEE: ReportHandler = { id: 2, displayName: '이민지', jobRole: JobRole.UX_UI };
const PARK: ReportHandler = { id: 3, displayName: '박서버', jobRole: JobRole.BE };

/** 리뷰 사진 자리를 채우는 단색 그림. 실제 사진 주소 대신 쓴다. */
const toMockPhoto = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="208" height="208"><rect width="208" height="208" fill="${color}"/></svg>`
  )}`;
/** 작성자가 지운 사진처럼 열리지 않는 주소. 화면은 '불러오지 못했어요'를 보여 준다. */
const DELETED_PHOTO_URL = '/mock/deleted-review-photo.jpg';

/** 리뷰 스냅샷을 만든다. */
const reviewSnapshot = (snapshot: Omit<ReportReviewSnapshot, 'type'>): ReportReviewSnapshot => ({
  type: ReportTargetType.REVIEW,
  ...snapshot,
});
/** 말풍선 스냅샷을 만든다. */
const bubbleSnapshot = (snapshot: Omit<ReportBubbleSnapshot, 'type'>): ReportBubbleSnapshot => ({
  type: ReportTargetType.NEIGHBOR_BUBBLE,
  ...snapshot,
});
/** 프로필 스냅샷을 만든다. */
const profileSnapshot = (snapshot: Omit<ReportProfileSnapshot, 'type'>): ReportProfileSnapshot => ({
  type: ReportTargetType.NEIGHBOR_PROFILE,
  ...snapshot,
});

/**
 * 대상 11개(접수 5 · 조치 완료 3 · 조치 없음 3). #10~#7은 Figma '신고 목록 · 접수 탭' 행과 같다. 시각은 KST로 적었다.
 * 상세 화면 상태: #10 리뷰 접수(다시 접수됨), #9 말풍선 접수, #11 말풍선 만료, #8 프로필 접수(신고자에게만 숨김),
 * #7 리뷰 접수(신고 뒤 수정됨), #6~#1 처리 완료.
 */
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
        id: 1004,
        reporterName: '김보호',
        reason: ReportReason.ABUSIVE_OR_DISCRIMINATORY,
        detail: '원장님과 선생님을 비방하는 표현이 반복돼요',
        reportedAt: '2026-12-07T18:42:00+09:00',
        status: ReportStatus.RECEIVED,
      },
      {
        id: 1003,
        reporterName: '최원장',
        reason: ReportReason.ABUSIVE_OR_DISCRIMINATORY,
        detail: null,
        reportedAt: '2026-12-06T10:15:00+09:00',
        status: ReportStatus.RECEIVED,
      },
      {
        id: 1002,
        reporterName: '한지우',
        reason: ReportReason.FALSE_OR_MALICIOUS,
        detail: '직접 다녀 봤는데 방치한다는 내용은 사실과 달라요',
        reportedAt: '2026-12-05T20:03:00+09:00',
        status: ReportStatus.RECEIVED,
      },
      {
        id: 1001,
        reporterName: '정민호',
        reason: ReportReason.FALSE_OR_MALICIOUS,
        detail: null,
        reportedAt: '2026-11-27T22:40:00+09:00',
        status: ReportStatus.NO_ACTION,
      },
    ],
    detail: {
      targetState: ReportTargetState.VISIBLE,
      hiddenReporterCount: 0,
      snapshot: reviewSnapshot({
        schoolName: '해피독 유치원',
        rating: 2,
        content:
          '선생님들이 너무 불친절하고 강아지를 방치하는 것 같아요. 여기는 절대 보내지 마세요. 픽업 갈 때마다 아이가 구석에 혼자 있고, 물어봐도 제대로 대답을 안 해 주세요. 원장님 태도도 별로라 다른 보호자분들도 꼭 다시 생각해 보셨으면 해요.',
        writtenAt: '2026-11-21T14:10:00+09:00',
        isCurrentlyAttending: false,
        imageUrls: [toMockPhoto('#f3d9c2'), toMockPhoto('#d8e4ef'), DELETED_PHOTO_URL],
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [
        {
          type: ReportReopenedHistoryType.REOPENED,
          occurredAt: '2026-12-05T20:03:00+09:00',
          previousStatus: ReportReopenedHistoryPreviousStatus.NO_ACTION,
          reporterName: '한지우',
        },
        {
          type: ReportHandledHistoryType.HANDLED,
          occurredAt: '2026-11-28T14:20:00+09:00',
          handler: LEE,
          action: ReportAction.NO_ACTION,
          noActionReason: ReportHandledHistoryNoActionReason.NOT_VIOLATION,
          memo: '불만 표현 수준으로 판단. 비방 수위 낮음.',
        },
      ],
      result: null,
      authorEmail: 'haneul.jung@gmail.com',
      authorReportedTargetCount: 2,
    },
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
      {
        id: 902,
        reporterName: '윤다은',
        reason: ReportReason.BUBBLE_PERSONAL_INFO,
        detail: '정확한 만남 장소를 공개하고 있어요',
        reportedAt: '2026-12-07T16:10:00+09:00',
        status: ReportStatus.RECEIVED,
      },
      {
        id: 901,
        reporterName: '강민호',
        reason: ReportReason.BUBBLE_PERSONAL_INFO,
        detail: null,
        reportedAt: '2026-12-07T09:30:00+09:00',
        status: ReportStatus.RECEIVED,
      },
    ],
    detail: {
      targetState: ReportTargetState.VISIBLE,
      hiddenReporterCount: 0,
      snapshot: bubbleSnapshot({
        petName: '몽실이',
        petAge: 4,
        petImageUrl: null,
        content: '망원 한강공원 3번 출입구 7시에 봐요',
        writtenAt: '2026-12-07T08:40:00+09:00',
        expiresAt: '2026-12-08T08:40:00+09:00',
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [],
      result: null,
      authorEmail: 'serin.oh@gmail.com',
      authorReportedTargetCount: 1,
    },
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
      {
        id: 801,
        reporterName: '임하린',
        reason: ReportReason.PROFILE_SEXUAL_PHOTO,
        detail: '강아지 사진이 아니라 불쾌한 이미지예요',
        reportedAt: '2026-12-06T21:05:00+09:00',
        status: ReportStatus.RECEIVED,
      },
    ],
    detail: {
      targetState: ReportTargetState.HIDDEN_FROM_REPORTERS,
      hiddenReporterCount: 1,
      snapshot: profileSnapshot({
        petName: '보리',
        petAge: 3,
        petBreed: '말티즈',
        petGender: ReportProfileSnapshotPetGender.MALE,
        petImageUrl: null,
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [],
      result: null,
      authorEmail: 'jian.seo@gmail.com',
      authorReportedTargetCount: 3,
    },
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
    entries: [
      {
        id: 701,
        reporterName: '배수아',
        reason: ReportReason.ADVERTISEMENT,
        detail: null,
        reportedAt: '2026-12-05T11:30:00+09:00',
        status: ReportStatus.RECEIVED,
      },
    ],
    detail: {
      targetState: ReportTargetState.VISIBLE,
      hiddenReporterCount: 0,
      snapshot: reviewSnapshot({
        schoolName: '멍멍스쿨',
        rating: 3,
        content:
          '근처 다른 유치원이 훨씬 저렴하고 시설도 좋아요. 상담은 프로필 링크로 주세요. 여기는 가격에 비해 프로그램이 아쉬웠어요.',
        writtenAt: '2026-12-04T09:15:00+09:00',
        isCurrentlyAttending: null,
        imageUrls: [],
      }),
      modifiedAt: '2026-12-06T09:00:00+09:00',
      isModifiedAfterReport: true,
      histories: [],
      result: null,
      authorEmail: 'taeo.moon@gmail.com',
      authorReportedTargetCount: 1,
    },
  },
  {
    id: 11,
    status: ReportStatus.RECEIVED,
    targetType: ReportTargetType.NEIGHBOR_BUBBLE,
    targetId: 20466,
    targetName: '두리',
    summary: '수제 간식 공구합니다 오픈채팅으로 오세요',
    handler: null,
    authorName: '하도윤',
    entries: [
      {
        id: 1102,
        reporterName: '윤다은',
        reason: ReportReason.BUBBLE_AD,
        detail: '같은 홍보 글을 동네마다 올리고 있어요',
        reportedAt: '2026-11-30T19:20:00+09:00',
        status: ReportStatus.RECEIVED,
      },
      {
        id: 1101,
        reporterName: '홍도윤',
        reason: ReportReason.BUBBLE_AD,
        detail: null,
        reportedAt: '2026-11-30T12:47:00+09:00',
        status: ReportStatus.RECEIVED,
      },
    ],
    detail: {
      targetState: ReportTargetState.EXPIRED,
      hiddenReporterCount: 0,
      snapshot: bubbleSnapshot({
        petName: '두리',
        petAge: null,
        petImageUrl: null,
        content: '수제 간식 공구합니다 오픈채팅으로 오세요',
        writtenAt: '2026-11-30T11:02:00+09:00',
        expiresAt: '2026-12-01T11:02:00+09:00',
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [],
      result: null,
      authorEmail: 'doyoon.ha@gmail.com',
      authorReportedTargetCount: 1,
    },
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
      {
        id: 602,
        reporterName: '김보호',
        reason: ReportReason.BUBBLE_PERSONAL_INFO,
        detail: '전화번호가 그대로 보여요',
        reportedAt: '2026-11-28T14:20:00+09:00',
        status: ReportStatus.ACTION_TAKEN,
      },
      {
        id: 601,
        reporterName: '홍도윤',
        reason: ReportReason.BUBBLE_AD,
        detail: null,
        reportedAt: '2026-11-28T13:05:00+09:00',
        status: ReportStatus.ACTION_TAKEN,
      },
    ],
    detail: {
      targetState: ReportTargetState.REMOVED_BY_OPERATOR,
      hiddenReporterCount: 0,
      snapshot: bubbleSnapshot({
        petName: '초코',
        petAge: 2,
        petImageUrl: null,
        content: '오늘 저녁 산책 같이 하실 분 연락 주세요 010-1234-5678',
        writtenAt: '2026-11-28T12:30:00+09:00',
        expiresAt: '2026-11-29T12:30:00+09:00',
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [
        {
          type: ReportHandledHistoryType.HANDLED,
          occurredAt: '2026-11-28T15:02:00+09:00',
          handler: KIM,
          action: ReportAction.DELETE_BUBBLE,
          noActionReason: null,
          memo: '전화번호 노출. 말풍선 삭제 처리.',
        },
      ],
      result: {
        action: ReportAction.DELETE_BUBBLE,
        violationReason: ReportReason.BUBBLE_PERSONAL_INFO,
        noActionReason: null,
        memo: '전화번호 노출. 말풍선 삭제 처리.',
        handler: KIM,
        handledAt: '2026-11-28T15:02:00+09:00',
        notifiedReporterCount: 2,
        isAuthorNotified: true,
      },
      authorEmail: 'yuna.jang@gmail.com',
      authorReportedTargetCount: 2,
    },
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
      {
        id: 501,
        reporterName: '최원장',
        reason: ReportReason.FALSE_OR_MALICIOUS,
        detail: '하원 시간은 늦은 적이 없어요',
        reportedAt: '2026-11-25T19:40:00+09:00',
        status: ReportStatus.NO_ACTION,
      },
    ],
    detail: {
      targetState: ReportTargetState.VISIBLE,
      hiddenReporterCount: 0,
      snapshot: reviewSnapshot({
        schoolName: '바우하우스 유치원',
        rating: 4,
        content: '하원 시간이 자주 늦어져서 조금 아쉬웠어요. 그래도 선생님들은 친절해요.',
        writtenAt: '2026-11-20T18:00:00+09:00',
        isCurrentlyAttending: true,
        imageUrls: [],
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [
        {
          type: ReportHandledHistoryType.HANDLED,
          occurredAt: '2026-11-26T10:12:00+09:00',
          handler: LEE,
          action: ReportAction.NO_ACTION,
          noActionReason: ReportHandledHistoryNoActionReason.NOT_VIOLATION,
          memo: null,
        },
      ],
      result: {
        action: ReportAction.NO_ACTION,
        violationReason: null,
        noActionReason: ReportHandledHistoryNoActionReason.NOT_VIOLATION,
        memo: null,
        handler: LEE,
        handledAt: '2026-11-26T10:12:00+09:00',
        notifiedReporterCount: 1,
        isAuthorNotified: false,
      },
      authorEmail: 'yejun.shin@gmail.com',
      authorReportedTargetCount: 1,
    },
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
      {
        id: 403,
        reporterName: '윤다은',
        reason: ReportReason.PROFILE_ABUSIVE_NAME,
        detail: null,
        reportedAt: '2026-11-20T08:10:00+09:00',
        status: ReportStatus.ACTION_TAKEN,
      },
      {
        id: 402,
        reporterName: '한지우',
        reason: ReportReason.PROFILE_UNRELATED_PHOTO,
        detail: '연예인 사진이에요',
        reportedAt: '2026-11-19T22:00:00+09:00',
        status: ReportStatus.ACTION_TAKEN,
      },
      {
        id: 401,
        reporterName: '강민호',
        reason: ReportReason.PROFILE_ABUSIVE_NAME,
        detail: null,
        reportedAt: '2026-11-18T12:00:00+09:00',
        status: ReportStatus.ACTION_TAKEN,
      },
    ],
    detail: {
      targetState: ReportTargetState.REMOVED_BY_OPERATOR,
      hiddenReporterCount: 0,
      snapshot: profileSnapshot({
        petName: '두부',
        petAge: 2,
        petBreed: '푸들',
        petGender: ReportProfileSnapshotPetGender.FEMALE,
        petImageUrl: toMockPhoto('#e9e2d0'),
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [
        {
          type: ReportHandledHistoryType.HANDLED,
          occurredAt: '2026-11-20T11:30:00+09:00',
          handler: KIM,
          action: ReportAction.HIDE_PROFILE,
          noActionReason: null,
          memo: '반복 신고. 프로필 숨김.',
        },
      ],
      result: {
        action: ReportAction.HIDE_PROFILE,
        violationReason: ReportReason.PROFILE_ABUSIVE_NAME,
        noActionReason: null,
        memo: '반복 신고. 프로필 숨김.',
        handler: KIM,
        handledAt: '2026-11-20T11:30:00+09:00',
        notifiedReporterCount: 3,
        isAuthorNotified: true,
      },
      authorEmail: 'narae.kwon@gmail.com',
      authorReportedTargetCount: 3,
    },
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
      {
        id: 301,
        reporterName: '배수아',
        reason: ReportReason.BUBBLE_REPEATED,
        detail: null,
        reportedAt: '2026-11-12T17:25:00+09:00',
        status: ReportStatus.NO_ACTION,
      },
    ],
    detail: {
      targetState: ReportTargetState.EXPIRED,
      hiddenReporterCount: 0,
      snapshot: bubbleSnapshot({
        petName: '콩이',
        petAge: 1,
        petImageUrl: null,
        content: '같이 산책해요 같이 산책해요 같이 산책해요',
        writtenAt: null,
        expiresAt: null,
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [
        {
          type: ReportHandledHistoryType.HANDLED,
          occurredAt: '2026-11-14T09:40:00+09:00',
          handler: PARK,
          action: ReportAction.NO_ACTION,
          noActionReason: null,
          memo: '이미 만료된 말풍선.',
        },
      ],
      result: {
        action: ReportAction.NO_ACTION,
        violationReason: null,
        noActionReason: null,
        memo: '이미 만료된 말풍선.',
        handler: PARK,
        handledAt: '2026-11-14T09:40:00+09:00',
        notifiedReporterCount: 1,
        isAuthorNotified: false,
      },
      authorEmail: null,
      authorReportedTargetCount: 1,
    },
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
      {
        id: 202,
        reporterName: '임하린',
        reason: ReportReason.COPYRIGHT_INFRINGEMENT,
        detail: '제 블로그 사진을 허락 없이 썼어요',
        reportedAt: '2026-11-03T10:00:00+09:00',
        status: ReportStatus.ACTION_TAKEN,
      },
      {
        id: 201,
        reporterName: '홍도윤',
        reason: ReportReason.REPETITIVE,
        detail: null,
        reportedAt: '2026-11-02T09:20:00+09:00',
        status: ReportStatus.ACTION_TAKEN,
      },
    ],
    detail: {
      targetState: ReportTargetState.REMOVED_BY_OPERATOR,
      hiddenReporterCount: 0,
      snapshot: reviewSnapshot({
        schoolName: '튼튼 애견유치원',
        rating: 5,
        content: '사진은 다른 블로그에서 가져왔어요 출처는 따로 적지 않을게요. 시설이 넓고 깨끗해요.',
        writtenAt: '2026-11-01T20:00:00+09:00',
        isCurrentlyAttending: true,
        imageUrls: [toMockPhoto('#dfe8d6')],
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [
        {
          type: ReportHandledHistoryType.HANDLED,
          occurredAt: '2026-11-03T16:45:00+09:00',
          handler: LEE,
          action: ReportAction.DELETE_REVIEW,
          noActionReason: null,
          memo: '다른 블로그 사진을 출처 없이 사용. 리뷰 삭제.',
        },
      ],
      result: {
        action: ReportAction.DELETE_REVIEW,
        violationReason: ReportReason.COPYRIGHT_INFRINGEMENT,
        noActionReason: null,
        memo: '다른 블로그 사진을 출처 없이 사용. 리뷰 삭제.',
        handler: LEE,
        handledAt: '2026-11-03T16:45:00+09:00',
        notifiedReporterCount: 2,
        isAuthorNotified: true,
      },
      authorEmail: 'byeol.namgung@gmail.com',
      authorReportedTargetCount: 1,
    },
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
    entries: [
      {
        id: 101,
        reporterName: '김보호',
        reason: ReportReason.PROFILE_OTHER,
        detail: '이름이 마음에 안 들어요',
        reportedAt: '2026-10-20T15:45:00+09:00',
        status: ReportStatus.NO_ACTION,
      },
    ],
    detail: {
      targetState: ReportTargetState.VISIBLE,
      hiddenReporterCount: 0,
      snapshot: profileSnapshot({
        petName: '하루',
        petAge: 5,
        petBreed: null,
        petGender: null,
        petImageUrl: null,
      }),
      modifiedAt: null,
      isModifiedAfterReport: false,
      histories: [
        {
          type: ReportHandledHistoryType.HANDLED,
          occurredAt: '2026-10-21T09:00:00+09:00',
          handler: KIM,
          action: ReportAction.NO_ACTION,
          noActionReason: ReportHandledHistoryNoActionReason.NOT_VIOLATION,
          memo: '위반 아님.',
        },
      ],
      result: {
        action: ReportAction.NO_ACTION,
        violationReason: null,
        noActionReason: ReportHandledHistoryNoActionReason.NOT_VIOLATION,
        memo: '위반 아님.',
        handler: KIM,
        handledAt: '2026-10-21T09:00:00+09:00',
        notifiedReporterCount: 1,
        isAuthorNotified: false,
      },
      authorEmail: 'chaewon.yu@gmail.com',
      authorReportedTargetCount: 1,
    },
  },
];

/** 화면에 보이는 대상 ID 접두어(명세 `ReportSummary.targetId`). */
const TARGET_ID_PREFIXES: Record<ReportTargetType, string> = {
  [ReportTargetType.REVIEW]: 'R-',
  [ReportTargetType.NEIGHBOR_BUBBLE]: 'B-',
  [ReportTargetType.NEIGHBOR_PROFILE]: 'D-',
};

/** 대상 유형마다 고를 수 있는 조치(명세 `ReportAction`). */
const ACTIONS_BY_TARGET_TYPE: Record<ReportTargetType, ReportAction[]> = {
  [ReportTargetType.REVIEW]: [ReportAction.DELETE_REVIEW, ReportAction.NO_ACTION],
  [ReportTargetType.NEIGHBOR_BUBBLE]: [ReportAction.DELETE_BUBBLE, ReportAction.NO_ACTION],
  [ReportTargetType.NEIGHBOR_PROFILE]: [ReportAction.REMOVE_PHOTO, ReportAction.HIDE_PROFILE, ReportAction.NO_ACTION],
};

/** 짧게 기다린다. 로딩 상태를 보이게 하려는 용도다. */
const wait = () => new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));

/** 서버의 오류 응답처럼 보이는 axios 오류를 만든다. 화면은 상태 코드와 `code`로 나눠 처리한다. */
const createApiError = (status: number, code: string, message: string) =>
  new AxiosError(message, AxiosError.ERR_BAD_REQUEST, undefined, undefined, {
    status,
    statusText: '',
    data: { code, message },
    headers: {},
    config: { headers: new AxiosHeaders() },
  } satisfies AxiosResponse);

/** 신고 번호로 대상을 찾는다. 없으면 서버처럼 404를 던진다. */
const findTarget = (id: number) => {
  const target = MOCK_REPORT_TARGETS.find((item) => item.id === id);
  if (!target) throw createApiError(404, ReportNotFoundErrorCode.REPORT_NOT_FOUND, '신고를 찾을 수 없습니다.');
  return target;
};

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

/** 사유별 건수. 많은 순, 같으면 그중 가장 최근에 신고된 사유 순(명세 `ReportDetail.reasonCounts`). */
const countReasons = (entries: MockReportEntry[]): ReportReasonCount[] => {
  const counts = new Map<ReportReason, { count: number; latest: string }>();
  for (const entry of entries) {
    const current = counts.get(entry.reason) ?? { count: 0, latest: '' };
    const reportedAt = new Date(entry.reportedAt).toISOString();
    counts.set(entry.reason, {
      count: current.count + 1,
      latest: reportedAt > current.latest ? reportedAt : current.latest,
    });
  }
  return [...counts.entries()]
    .sort(([, left], [, right]) => right.count - left.count || right.latest.localeCompare(left.latest))
    .map(([reason, { count }]) => ({ reason, count }));
};

/**
 * 목록 한 행이 세는 신고(명세 `ReportSummary.reportCount`). 접수 상태면 접수 중인 신고,
 * 처리가 끝났으면 마지막 처리 결과와 같은 상태의 신고다.
 */
const getCountedEntries = (target: MockReportTarget) =>
  target.entries.filter((entry) => entry.status === target.status);

/** 대상을 목록 한 행으로 바꾼다. 시각은 서버처럼 UTC ISO 문자열로 준다. */
const toReportSummary = (target: MockReportTarget): ReportSummary => {
  const counted = getCountedEntries(target);
  return {
    id: target.id,
    status: target.status,
    targetType: target.targetType,
    targetId: target.targetId,
    targetName: target.targetName,
    summary: target.summary,
    handler: target.handler,
    mainReason: countReasons(counted)[0].reason,
    reportCount: counted.length,
    lastReportedAt: new Date(
      Math.max(...target.entries.map((entry) => new Date(entry.reportedAt).getTime()))
    ).toISOString(),
  };
};

/**
 * 지금 고를 수 있는 조치(명세 `ReportDetail.availableActions`). 처리가 끝났으면 없고,
 * 신고 뒤 수정됐거나 대상이 만료·삭제·노출 끔·운영 삭제 상태면 조치 없음만 있다.
 */
const getAvailableActions = (target: MockReportTarget): ReportAction[] => {
  if (target.status !== ReportStatus.RECEIVED) return [];
  const { targetState, isModifiedAfterReport } = target.detail;
  const isActionable =
    targetState === ReportTargetState.VISIBLE || targetState === ReportTargetState.HIDDEN_FROM_REPORTERS;
  if (isModifiedAfterReport || !isActionable) return [ReportAction.NO_ACTION];
  return ACTIONS_BY_TARGET_TYPE[target.targetType];
};

/** 대상을 상세 응답으로 바꾼다. 화면이 캐시를 고쳐도 원본이 바뀌지 않게 복사해 준다. */
const toReportDetail = (target: MockReportTarget): ReportDetail => {
  const { authorEmail, authorReportedTargetCount, ...detail } = target.detail;
  const pendingCount = target.entries.filter((entry) => entry.status === ReportStatus.RECEIVED).length;
  return structuredClone({
    id: target.id,
    status: target.status,
    targetType: target.targetType,
    targetId: target.targetId,
    targetName: target.targetName,
    ...detail,
    reports: [...target.entries]
      .sort((left, right) => new Date(right.reportedAt).getTime() - new Date(left.reportedAt).getTime())
      .map((entry) => ({ ...entry, reportedAt: new Date(entry.reportedAt).toISOString() })),
    reasonCounts: countReasons(target.entries),
    availableActions: getAvailableActions(target),
    pendingReportCount: pendingCount,
    notifiableReporterCount: pendingCount,
    author:
      authorEmail === null
        ? null
        : { name: target.authorName, email: authorEmail, reportedTargetCount: authorReportedTargetCount },
  });
};

/**
 * 목록 조건(검색·상태·대상 유형·사유 분류·기간)에 맞는 대상을 마지막 신고일 순서로 준다.
 * 기본은 최신순이고 `OLDEST`면 오래된순이며, 마지막 신고일이 같으면 어느 쪽이든 신고 번호 내림차순이다(공통 정렬 규칙).
 */
const filterReportSummaries = (params: ReportFilterRequest) => {
  const direction = params.sort === SortParameter.OLDEST ? -1 : 1;
  const keyword = params.keyword?.trim() ?? '';
  const categoryReasons = params.reasonCategory ? REPORT_REASONS_BY_CATEGORY[params.reasonCategory] : undefined;
  return MOCK_REPORT_TARGETS.filter((target) => {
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
    .sort((left, right) => direction * right.lastReportedAt.localeCompare(left.lastReportedAt) || right.id - left.id);
};

/**
 * `GET /reports` 대신 답한다. 검색·상태·대상 유형·사유 분류·기간(신고가 1건이라도 들어온 대상)을 함께 걸러
 * 마지막 신고일 순서(기본 최신순, 같으면 신고 번호 내림차순)로 한 페이지를 준다.
 */
export const listReports = async (params: ReportListRequest = {}): Promise<ReportSummaryPage> => {
  await wait();
  const items = filterReportSummaries(params);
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

/** `GET /reports/{id}` 대신 답한다. 없는 번호는 404다. */
export const getReport = async (id: number): Promise<ReportDetail> => {
  await wait();
  return toReportDetail(findTarget(id));
};

/** `GET /reports/{id}/adjacent` 대신 답한다. 같은 목록 조건·순서에서 앞뒤 신고 번호를 주고, 조건에 없으면 둘 다 `null`이다. */
export const getAdjacentReports = async (id: number, params: ReportFilterRequest = {}): Promise<ReportAdjacent> => {
  await wait();
  findTarget(id);
  const ids = filterReportSummaries(params).map((item) => item.id);
  const index = ids.indexOf(id);
  if (index === -1) return { prevId: null, nextId: null };
  return { prevId: ids[index - 1] ?? null, nextId: ids[index + 1] ?? null };
};

/** 처리한 팀원. 로그인한 내 프로필을 쓴다. */
const getCurrentHandler = (): ReportHandler => {
  const user = useAuthStore.getState().user;
  return {
    id: user?.id ?? 0,
    displayName: user?.displayName ?? user?.googleName ?? '나',
    jobRole: user?.jobRole ?? JobRole.PM,
  };
};

/**
 * `POST /reports/{id}/actions` 대신 답한다. 접수 중인 신고 전체에 같은 결과를 적용하고 바뀐 상세를 준다.
 * 이미 처리됐거나 지금 고를 수 없는 조치면 409다.
 */
export const handleReport = async (id: number, request: HandleReportRequest): Promise<ReportDetail> => {
  await wait();
  const target = findTarget(id);
  if (target.status !== ReportStatus.RECEIVED) {
    throw createApiError(409, ReportConflictErrorCode.REPORT_ALREADY_HANDLED, '이미 처리된 신고입니다.');
  }
  const availableActions = getAvailableActions(target);
  if (!availableActions.includes(request.action)) {
    throw createApiError(409, ReportConflictErrorCode.REPORT_ACTION_UNAVAILABLE, '고를 수 없는 조치입니다.');
  }
  const isNoAction = request.action === ReportAction.NO_ACTION;
  const status = isNoAction ? ReportStatus.NO_ACTION : ReportStatus.ACTION_TAKEN;
  const handler = getCurrentHandler();
  const handledAt = new Date().toISOString();
  // 조치 없음의 이유: 신고 뒤 수정돼 조치 없음만 고를 수 있었으면 그 이유, 다른 조치도 고를 수 있었으면 위반 아님.
  const noActionReason = !isNoAction
    ? null
    : target.detail.isModifiedAfterReport
      ? ReportHandledHistoryNoActionReason.MODIFIED_AFTER_REPORT
      : availableActions.length > 1
        ? ReportHandledHistoryNoActionReason.NOT_VIOLATION
        : null;
  const pending = target.entries.filter((entry) => entry.status === ReportStatus.RECEIVED);
  for (const entry of pending) entry.status = status;
  target.status = status;
  target.handler = handler;
  if (
    request.action === ReportAction.DELETE_REVIEW ||
    request.action === ReportAction.DELETE_BUBBLE ||
    request.action === ReportAction.HIDE_PROFILE
  ) {
    target.detail.targetState = ReportTargetState.REMOVED_BY_OPERATOR;
    target.detail.hiddenReporterCount = 0;
  }
  target.detail.histories = [
    {
      type: ReportHandledHistoryType.HANDLED,
      occurredAt: handledAt,
      handler,
      action: request.action,
      noActionReason,
      memo: request.memo,
    },
    ...target.detail.histories,
  ];
  target.detail.result = {
    action: request.action,
    violationReason: isNoAction ? null : request.violationReason,
    noActionReason,
    memo: request.memo,
    handler,
    handledAt,
    notifiedReporterCount: pending.length,
    isAuthorNotified: !isNoAction && target.detail.authorEmail !== null,
  };
  return toReportDetail(target);
};
