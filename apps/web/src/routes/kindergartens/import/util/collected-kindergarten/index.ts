import type { CollectedKindergarten, KindergartenWarning } from '../../type/collected-kindergarten';

/** 한국 영역 대략 범위. 이 밖 좌표는 수집 오류로 보고 경고한다. */
const KOREA_BOUNDS = { minLatitude: 33, maxLatitude: 39.5, minLongitude: 124.5, maxLongitude: 132 } as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function countPhotos(raw: Record<string, unknown>): number {
  let count = 0;
  if (asText(raw.thumbnail_url) || asText(raw.thumbnail_s3_key)) count += 1;
  for (const key of ['menu_image_urls', 'menu_image_s3_keys', 'image_urls', 'images']) {
    const value = raw[key];
    if (Array.isArray(value)) count += value.filter((item) => asText(item) !== '').length;
  }
  return count;
}

/** 수집기 원본의 `"09:00 - 19:00"` 문자열과 변환본의 `{ open, close }` 객체를 모두 읽는다. */
function describeTimeRange(value: unknown): string {
  if (typeof value === 'string') {
    const match = value.match(/(\d{1,2}:\d{2})\s*[-~]\s*(\d{1,2}:\d{2})/);
    return match ? `${match[1]}~${match[2]}` : '';
  }
  const span = asRecord(value);
  const open = span ? asText(span.open) : '';
  const close = span ? asText(span.close) : '';
  return open && close ? `${open}~${close}` : '';
}

/** 수집기 원본의 요일별 `days` 객체를 읽는다. 평일·주말 압축 표기가 없을 때만 쓴다. */
function describeDayHours(value: unknown): string {
  const days = asRecord(value);
  if (!days) return '';
  const entries = ['월', '화', '수', '목', '금', '토', '일']
    .map((day) => ({ day, range: describeTimeRange(days[day]) }))
    .filter((entry) => entry.range);
  if (entries.length === 0) return '';
  if (entries.length === 7 && entries.every((entry) => entry.range === entries[0].range)) {
    return `매일 ${entries[0].range}`;
  }
  return entries.map((entry) => `${entry.day} ${entry.range}`).join(' · ');
}

function describeBusinessHours(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (!Array.isArray(value) || value.length === 0) return '';
  const parts: string[] = [];
  for (const entry of value) {
    const record = asRecord(entry);
    if (!record) continue;
    if (record.is_24h === true) {
      parts.push('24시간');
      continue;
    }
    const entryParts: string[] = [];
    for (const key of ['weekdays', 'weekends']) {
      const range = describeTimeRange(record[key]);
      if (range) entryParts.push(`${key === 'weekdays' ? '평일' : '주말'} ${range}`);
    }
    if (entryParts.length === 0) {
      const dayHours = describeDayHours(record.days);
      if (dayHours) entryParts.push(dayHours);
    }
    const name = asText(record.name);
    const range = describeTimeRange(record);
    if (range) entryParts.push(`${name || '영업'} ${range}`);
    if (entryParts.length > 0 && Array.isArray(record.offdays)) {
      const offdays = record.offdays.map(asText).filter(Boolean);
      if (offdays.length > 0) entryParts.push(`${offdays.join('·')} 휴무`);
    }
    parts.push(...entryParts);
  }
  return parts.join(' · ');
}

function describePrice(raw: Record<string, unknown>): string {
  const direct = asText(raw.price) || asText(raw.price_text);
  if (direct) return direct;
  const menus = raw.menus;
  if (!Array.isArray(menus) || menus.length === 0) return '';
  const parts: string[] = [];
  for (const menu of menus) {
    const record = asRecord(menu);
    if (!record) continue;
    const name = asText(record.name);
    const price = asText(record.price);
    if (price) parts.push(name ? `${name} ${price}` : price);
  }
  return parts.join(' · ');
}

/**
 * 수집 JSON을 검수 행으로 바꾼다. 최상위가 배열이거나 `items` 배열을 담은 객체여야 한다.
 * 수집기(collection-only)와 변환본(info_new 형식) 필드명을 모두 받는다.
 */
export function parseCollectedKindergartens(jsonText: string): CollectedKindergarten[] {
  const parsed: unknown = JSON.parse(jsonText);
  const list = Array.isArray(parsed) ? parsed : asRecord(parsed)?.items;
  if (!Array.isArray(list)) {
    throw new Error('JSON 최상위가 배열이거나 items 배열을 담은 객체여야 합니다.');
  }
  return list.map((item, index) => {
    const raw = asRecord(item) ?? {};
    const placeId = asText(raw.id) || asText(raw.place_id) || asText(raw.placeId);
    return {
      rowId: `row-${index}`,
      placeId: placeId || null,
      name: asText(raw.name),
      address: asText(raw.road_address) || asText(raw.address),
      phone: asText(raw.tel) || asText(raw.phone),
      businessHours: describeBusinessHours(raw.business_hours ?? raw.businessHours),
      price: describePrice(raw),
      photoCount: countPhotos(raw),
      latitude: asNumber(raw.lat ?? raw.latitude),
      longitude: asNumber(raw.lng ?? raw.longitude),
      raw,
    };
  });
}

/**
 * 행 하나의 확인 필요 항목을 계산한다.
 * `duplicatePlaceIds`는 같은 파일 안에 두 번 이상 나온 장소 ID, `existingPlaceIds`는 이미 등록된 장소 ID다.
 */
export function getKindergartenWarnings(
  row: CollectedKindergarten,
  duplicatePlaceIds: ReadonlySet<string>,
  existingPlaceIds: ReadonlySet<string>
): KindergartenWarning[] {
  const warnings: KindergartenWarning[] = [];
  if (!row.placeId) {
    warnings.push({ code: 'MISSING_PLACE_ID', field: 'placeId', message: '네이버 장소 ID가 없습니다.' });
  } else {
    if (duplicatePlaceIds.has(row.placeId)) {
      warnings.push({
        code: 'DUPLICATE_IN_FILE',
        field: 'status',
        message: '같은 파일 안에 같은 장소 ID가 또 있습니다.',
      });
    }
    if (existingPlaceIds.has(row.placeId)) {
      warnings.push({
        code: 'DUPLICATE_EXISTING',
        field: 'status',
        message: '이미 등록된 유치원과 장소 ID가 같습니다.',
      });
    }
  }
  if (!row.name) {
    warnings.push({ code: 'MISSING_NAME', field: 'name', message: '업체명이 없습니다.' });
  } else if (!row.name.includes('유치원') && !row.name.includes('호텔')) {
    warnings.push({ code: 'NAME_NO_KEYWORD', field: 'name', message: '업체명에 유치원·호텔 키워드가 없습니다.' });
  }
  if (!row.phone) warnings.push({ code: 'MISSING_PHONE', field: 'phone', message: '전화번호가 없습니다.' });
  if (!row.address) warnings.push({ code: 'MISSING_ADDRESS', field: 'address', message: '주소가 없습니다.' });
  if (row.latitude === null || row.longitude === null) {
    warnings.push({ code: 'MISSING_COORDINATES', field: 'coordinates', message: '좌표가 없습니다.' });
  } else if (
    row.latitude < KOREA_BOUNDS.minLatitude ||
    row.latitude > KOREA_BOUNDS.maxLatitude ||
    row.longitude < KOREA_BOUNDS.minLongitude ||
    row.longitude > KOREA_BOUNDS.maxLongitude
  ) {
    warnings.push({ code: 'COORDINATES_OUT_OF_KOREA', field: 'coordinates', message: '좌표가 한국 영역 밖입니다.' });
  }
  if (row.photoCount === 0) warnings.push({ code: 'NO_PHOTOS', field: 'photos', message: '사진이 없습니다.' });
  if (!row.businessHours) {
    warnings.push({ code: 'NO_BUSINESS_HOURS', field: 'businessHours', message: '영업시간이 없습니다.' });
  }
  if (!row.price) warnings.push({ code: 'NO_PRICE', field: 'price', message: '가격 정보가 없습니다.' });
  return warnings;
}

/** 같은 파일 안에서 두 번 이상 등장하는 장소 ID 집합. */
export function findDuplicatePlaceIds(rows: readonly CollectedKindergarten[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const row of rows) {
    if (!row.placeId) continue;
    if (seen.has(row.placeId)) duplicates.add(row.placeId);
    else seen.add(row.placeId);
  }
  return duplicates;
}

/** 인라인 수정한 값을 반영 요청용 원본에 되돌려 넣는다. */
export function applyEditsToRaw(row: CollectedKindergarten): Record<string, unknown> {
  return {
    ...row.raw,
    id: row.placeId,
    name: row.name,
    tel: row.phone,
    road_address: row.address,
    lat: row.latitude,
    lng: row.longitude,
  };
}
