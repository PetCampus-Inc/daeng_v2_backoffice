import { useMutation } from '@tanstack/react-query';

import { apiClient } from '@/api/client';
import { listServiceSchools } from '../../api/use-kindergartens';
import type { DuplicatePolicy, KindergartenWarningCode } from '../type/collected-kindergarten';

/**
 * 수집 데이터 반영 요청. 서버 구현 전이라 계약은 docs/work의 API 스펙을 따른다.
 * 경고가 남아 있어도 그대로 보낼 수 있고, 경고 코드는 이력으로 함께 남긴다.
 */
export type KindergartenImportRequest = {
  /** 업로드한 파일 이름. 이력 표시용. */
  fileName: string;
  duplicatePolicy: DuplicatePolicy;
  items: {
    /** 수집 원본에 인라인 수정 값을 반영한 객체. */
    data: Record<string, unknown>;
    warningCodes: KindergartenWarningCode[];
  }[];
};

export type KindergartenImportResponse = {
  importId: string;
  requestedCount: number;
  importedCount: number;
  overwrittenCount: number;
  skippedCount: number;
  warningCount: number;
};

export async function postKindergartenImport(request: KindergartenImportRequest): Promise<KindergartenImportResponse> {
  const { data } = await apiClient.post<KindergartenImportResponse>('/service-admin/kindergarten-imports', request);
  return data;
}

export function useImportKindergartens() {
  return useMutation({ mutationFn: postKindergartenImport });
}

/** 기존 등록 유치원의 네이버 장소 ID를 모아 중복 검사용 집합으로 만든다. */
const EXISTING_PAGE_SIZE = 100;
const EXISTING_MAX_PAGES = 50;

export async function getExistingPlaceIds(): Promise<{ placeIds: Set<string>; isTruncated: boolean }> {
  const placeIds = new Set<string>();
  let page = 1;
  let totalPages = 1;
  while (page <= totalPages && page <= EXISTING_MAX_PAGES) {
    const result = await listServiceSchools({ page, size: EXISTING_PAGE_SIZE });
    totalPages = result.totalPages;
    for (const item of result.items) {
      if (item.kindergartenPlaceId) placeIds.add(item.kindergartenPlaceId);
    }
    page += 1;
  }
  return { placeIds, isTruncated: totalPages > EXISTING_MAX_PAGES };
}
