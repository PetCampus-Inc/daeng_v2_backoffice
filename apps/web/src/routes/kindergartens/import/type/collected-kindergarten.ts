/** 수집 JSON 한 건을 검수 화면에서 다루는 형태로 정규화한 값. 원본은 `raw`에 그대로 둔다. */
export type CollectedKindergarten = {
  /** 화면 행 식별자. 파일 안 순번 기반이라 장소 ID가 없어도 유일하다. */
  rowId: string;
  /** 네이버 장소 ID. 없으면 null. */
  placeId: string | null;
  name: string;
  address: string;
  phone: string;
  /** 영업시간 표시 문자열. 없으면 빈 문자열. */
  businessHours: string;
  /** 가격 표시 문자열. 없으면 빈 문자열. */
  price: string;
  photoCount: number;
  latitude: number | null;
  longitude: number | null;
  /** 수집 원본. 반영 요청에 그대로 실어 보낸다. */
  raw: Record<string, unknown>;
};

export type KindergartenWarningCode =
  | 'MISSING_PLACE_ID'
  | 'MISSING_NAME'
  | 'NAME_NO_KEYWORD'
  | 'MISSING_PHONE'
  | 'MISSING_ADDRESS'
  | 'MISSING_COORDINATES'
  | 'COORDINATES_OUT_OF_KOREA'
  | 'NO_PHOTOS'
  | 'NO_BUSINESS_HOURS'
  | 'NO_PRICE'
  | 'DUPLICATE_IN_FILE'
  | 'DUPLICATE_EXISTING';

export type KindergartenWarning = {
  code: KindergartenWarningCode;
  /** 경고가 붙는 표 열. */
  field: 'placeId' | 'name' | 'phone' | 'address' | 'coordinates' | 'photos' | 'businessHours' | 'price' | 'status';
  message: string;
};

/** 중복 건 반영 방식. */
export type DuplicatePolicy = 'OVERWRITE' | 'SKIP';
