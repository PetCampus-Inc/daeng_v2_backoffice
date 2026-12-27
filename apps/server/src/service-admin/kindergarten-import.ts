/** 수집 데이터 반영 판정. DB·Java 호출과 분리해 단위 테스트로 검증한다. */

export const WARNING_CODES = [
  'MISSING_PLACE_ID',
  'MISSING_NAME',
  'NAME_NO_KEYWORD',
  'MISSING_PHONE',
  'MISSING_ADDRESS',
  'MISSING_COORDINATES',
  'COORDINATES_OUT_OF_KOREA',
  'NO_PHOTOS',
  'NO_BUSINESS_HOURS',
  'NO_PRICE',
  'DUPLICATE_IN_FILE',
  'DUPLICATE_EXISTING',
] as const;

export type WarningCode = (typeof WARNING_CODES)[number];
export type DuplicatePolicy = 'SKIP' | 'OVERWRITE';
export type ImportItemResult = 'IMPORTED' | 'OVERWRITTEN' | 'SKIPPED';

export interface ImportItemInput {
  data: Record<string, unknown>;
  warningCodes: WarningCode[];
}

export interface PlannedImportItem extends ImportItemInput {
  placeId: string | null;
  result: ImportItemResult;
}

/** 수집 원본에서 네이버 장소 ID를 꺼낸다. 숫자·문자열 모두 허용하고 없으면 null이다. */
export function placeIdOf(data: Record<string, unknown>): string | null {
  const raw = data.id ?? data.placeId ?? data.place_id;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return String(Math.trunc(raw));
  if (typeof raw === 'string' && raw.trim() !== '') return raw.trim();
  return null;
}

/**
 * 항목별 처리 결과를 정한다.
 * - 장소 ID가 없으면 적재 키를 만들 수 없어 건너뛴다.
 * - 파일 안 중복은 첫 건만 반영하고 나머지는 정책과 무관하게 건너뛴다.
 * - 기존 등록·이전 반영과 겹치면 SKIP은 건너뛰고 OVERWRITE는 덮어쓴다.
 */
export function planImport(
  items: ImportItemInput[],
  existingPlaceIds: ReadonlySet<string>,
  duplicatePolicy: DuplicatePolicy
): PlannedImportItem[] {
  const seenInFile = new Set<string>();
  return items.map((item) => {
    const placeId = placeIdOf(item.data);
    let result: ImportItemResult;
    if (placeId === null || seenInFile.has(placeId)) {
      result = 'SKIPPED';
    } else if (existingPlaceIds.has(placeId)) {
      result = duplicatePolicy === 'OVERWRITE' ? 'OVERWRITTEN' : 'SKIPPED';
    } else {
      result = 'IMPORTED';
    }
    if (placeId !== null) seenInFile.add(placeId);
    return { ...item, placeId, result };
  });
}

export function summarizeImport(planned: PlannedImportItem[]) {
  return {
    requestedCount: planned.length,
    importedCount: planned.filter((item) => item.result === 'IMPORTED').length,
    overwrittenCount: planned.filter((item) => item.result === 'OVERWRITTEN').length,
    skippedCount: planned.filter((item) => item.result === 'SKIPPED').length,
    warningCount: planned.filter((item) => item.warningCodes.length > 0).length,
  };
}
