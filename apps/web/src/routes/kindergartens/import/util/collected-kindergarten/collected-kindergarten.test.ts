import { describe, expect, it } from 'vitest';

import { findDuplicatePlaceIds, getKindergartenWarnings, parseCollectedKindergartens } from './index';

const COMPLETE = {
  id: 123,
  name: '행복한 강아지 유치원',
  tel: '010-0000-0000',
  road_address: '경기도 용인시 기흥구',
  lat: 37.27,
  lng: 127.11,
  business_hours: [{ name: 'DEFAULT', weekdays: { open: '09:00', close: '19:00' } }],
  menus: [{ name: '종일반', price: '30000' }],
  thumbnail_url: 'https://example.com/a.jpg',
  menu_image_urls: ['https://example.com/b.jpg'],
};

describe('parseCollectedKindergartens', () => {
  it('수집기 형식을 검수 행으로 정규화한다', () => {
    const [row] = parseCollectedKindergartens(JSON.stringify([COMPLETE]));
    expect(row.placeId).toBe('123');
    expect(row.photoCount).toBe(2);
    expect(row.businessHours).toContain('09:00~19:00');
    expect(row.price).toContain('30000');
  });

  it('배열도 items도 아니면 오류를 던진다', () => {
    expect(() => parseCollectedKindergartens('{"a":1}')).toThrow();
  });
});

describe('getKindergartenWarnings', () => {
  it('완전한 행은 경고가 없다', () => {
    const [row] = parseCollectedKindergartens(JSON.stringify([COMPLETE]));
    expect(getKindergartenWarnings(row, new Set(), new Set())).toEqual([]);
  });

  it('누락·중복·키워드 없음·영역 밖 좌표를 경고한다', () => {
    const rows = parseCollectedKindergartens(
      JSON.stringify([
        { id: 1, name: '그냥 카페', lat: 0, lng: 0 },
        { id: 1, name: '그냥 카페', lat: 0, lng: 0 },
      ])
    );
    const codes = getKindergartenWarnings(rows[0], findDuplicatePlaceIds(rows), new Set(['1'])).map(
      (warning) => warning.code
    );
    expect(codes).toContain('DUPLICATE_IN_FILE');
    expect(codes).toContain('DUPLICATE_EXISTING');
    expect(codes).toContain('NAME_NO_KEYWORD');
    expect(codes).toContain('MISSING_PHONE');
    expect(codes).toContain('MISSING_ADDRESS');
    expect(codes).toContain('COORDINATES_OUT_OF_KOREA');
    expect(codes).toContain('NO_PHOTOS');
    expect(codes).toContain('NO_BUSINESS_HOURS');
    expect(codes).toContain('NO_PRICE');
  });
});
