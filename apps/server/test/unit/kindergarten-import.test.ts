import { describe, expect, test } from 'vitest';
import { placeIdOf, planImport, summarizeImport } from '../../src/service-admin/kindergarten-import.js';

const item = (id: unknown, warningCodes: never[] = []) => ({ data: { id }, warningCodes });

describe('placeIdOf', () => {
  test('숫자·문자열 ID를 문자열로 바꾼다', () => {
    expect(placeIdOf({ id: 1525984241 })).toBe('1525984241');
    expect(placeIdOf({ id: ' 123 ' })).toBe('123');
  });
  test('없거나 비어 있으면 null이다', () => {
    expect(placeIdOf({})).toBeNull();
    expect(placeIdOf({ id: '' })).toBeNull();
    expect(placeIdOf({ id: 0 })).toBeNull();
  });
});

describe('planImport', () => {
  test('장소 ID가 없으면 건너뛴다', () => {
    const [planned] = planImport([item(undefined)], new Set(), 'OVERWRITE');
    expect(planned.result).toBe('SKIPPED');
  });

  test('파일 안 중복은 첫 건만 반영한다', () => {
    const planned = planImport([item(1), item(1)], new Set(), 'OVERWRITE');
    expect(planned.map((row) => row.result)).toEqual(['IMPORTED', 'SKIPPED']);
  });

  test('기존 중복은 SKIP이면 건너뛰고 OVERWRITE면 덮어쓴다', () => {
    const existing = new Set(['1']);
    expect(planImport([item(1)], existing, 'SKIP')[0].result).toBe('SKIPPED');
    expect(planImport([item(1)], existing, 'OVERWRITE')[0].result).toBe('OVERWRITTEN');
  });

  test('경고가 있어도 반영을 막지 않는다', () => {
    const [planned] = planImport([{ data: { id: 2 }, warningCodes: ['MISSING_PHONE'] }], new Set(), 'SKIP');
    expect(planned.result).toBe('IMPORTED');
  });
});

describe('summarizeImport', () => {
  test('건수와 경고 건수를 센다', () => {
    const planned = planImport(
      [item(1), { data: { id: 2 }, warningCodes: ['NO_PHOTOS'] }, item(undefined)],
      new Set(['1']),
      'OVERWRITE'
    );
    expect(summarizeImport(planned)).toEqual({
      requestedCount: 3,
      importedCount: 1,
      overwrittenCount: 1,
      skippedCount: 1,
      warningCount: 1,
    });
  });
});
