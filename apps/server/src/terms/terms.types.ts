export const TERMS_KINDS = ['SERVICE_TERMS', 'PRIVACY_POLICY', 'LOCATION_TERMS', 'ANALYTICS_CONSENT'] as const;
export type TermsKind = (typeof TERMS_KINDS)[number];

/** 약관 종류의 표시 이름. `ANALYTICS_CONSENT`는 켜고 끌 수 있는 선택 동의 문서다. */
export const TERMS_KIND_NAMES: Record<TermsKind, string> = {
  SERVICE_TERMS: '서비스 이용약관',
  PRIVACY_POLICY: '개인정보 처리방침',
  LOCATION_TERMS: '위치기반서비스 이용약관',
  ANALYTICS_CONSENT: '서비스 이용 분석 동의',
};
