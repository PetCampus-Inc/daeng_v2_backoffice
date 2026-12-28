import type { NestExpressApplication } from '@nestjs/platform-express';
import express from 'express';
import { API_PREFIX } from './api.module.js';

/**
 * 유치원 수집 반영 본문 상한. API가 허용하는 최대 5,000건에 건당 약 3KiB(수집 원본+경고 코드)를
 * 곱한 값이다. 300건 파일(약 118KB)도 기본 제한(100KiB)을 넘으므로 이 경로만 따로 올린다.
 */
export const KINDERGARTEN_IMPORT_BODY_LIMIT = '16mb';
export const KINDERGARTEN_IMPORT_PATH = `/${API_PREFIX}/service-admin/kindergarten-imports`;

/**
 * 본문 파서를 직접 등록한다. Nest 기본 파서는 100KiB라 수집 파일 반영 요청이 컨트롤러에 닿기 전에
 * 거부된다. 반영 경로에만 큰 제한을 적용하고, 나머지 경로는 기본 제한을 유지한다.
 * 앱 생성 시 `bodyParser: false`로 기본 파서를 끈 뒤 호출해야 한다.
 */
export function configureBodyParsers(app: NestExpressApplication): void {
  app.use(KINDERGARTEN_IMPORT_PATH, express.json({ limit: KINDERGARTEN_IMPORT_BODY_LIMIT }));
  app.useBodyParser('json');
  app.useBodyParser('urlencoded', { extended: true });
}
