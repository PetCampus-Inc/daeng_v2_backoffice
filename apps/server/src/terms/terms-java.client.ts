import { Inject, Injectable } from '@nestjs/common';
import { JavaApiClient } from '../java-api/java-api.client.js';
import type { ContentBody } from '../java-api/content-body.js';
import {
  boError,
  invalidBodyError,
  javaDate,
  javaDateTime,
  requestData,
  type JavaErrors,
  type JavaPage,
  type JavaTemporal,
} from '../java-api/java-content.js';
import type { TermsKind } from './terms.types.js';

const TERMS = '/api/v0/platform-admin/legal-documents';
const PAGE_SIZE = 100;

type JavaKind = 'TERMS_OF_SERVICE' | 'PRIVACY_POLICY' | 'LOCATION_SERVICE_TERMS' | 'ANALYTICS_CONSENT';
const TO_JAVA_KIND: Record<TermsKind, JavaKind> = {
  SERVICE_TERMS: 'TERMS_OF_SERVICE',
  PRIVACY_POLICY: 'PRIVACY_POLICY',
  LOCATION_TERMS: 'LOCATION_SERVICE_TERMS',
  ANALYTICS_CONSENT: 'ANALYTICS_CONSENT',
};
const FROM_JAVA_KIND: Record<JavaKind, TermsKind> = {
  TERMS_OF_SERVICE: 'SERVICE_TERMS',
  PRIVACY_POLICY: 'PRIVACY_POLICY',
  LOCATION_SERVICE_TERMS: 'LOCATION_TERMS',
  ANALYTICS_CONSENT: 'ANALYTICS_CONSENT',
};

const TERMS_ERRORS: JavaErrors = {
  'PLATFORM-400-1': invalidBodyError,
  'PLATFORM_LEGAL_DOCUMENT-404-1': boError(404, 'TERMS_VERSION_NOT_FOUND'),
  'PLATFORM-409-1': boError(409, 'TERMS_VERSION_CONFLICT'),
  'PLATFORM-409-2': boError(409, 'TERMS_VERSION_CONFLICT'),
  'PLATFORM-409-5': boError(409, 'TERMS_VERSION_NOT_DRAFT'),
  'PLATFORM-409-6': boError(409, 'TERMS_VERSION_NOT_DRAFT'),
  'PLATFORM-409-7': boError(400, 'TERMS_EFFECTIVE_DATE_REQUIRED'),
  'PLATFORM-409-9': boError(409, 'TERMS_WITHDRAW_NOT_ALLOWED'),
  'PLATFORM-409-11': boError(400, 'TERMS_EFFECTIVE_DATE_DUPLICATED'),
  'PLATFORM-409-14': boError(400, 'TERMS_EFFECTIVE_DATE_IN_PAST'),
  'PLATFORM-409-15': boError(400, 'TERMS_EFFECTIVE_DATE_TOO_SOON'),
  'PLATFORM-409-16': boError(400, 'TERMS_EFFECTIVE_DATE_NOT_AFTER_LATEST'),
};

/** Java 약관 버전 목록 항목. 종류는 BO 값, 상태는 Java 값(`CANCELLED`)이다. */
export interface JavaTermsSummary {
  id: number;
  title: string;
  status: string;
  kind: TermsKind;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
  effectiveDate: string | null;
  announcedDate: string | null;
}

export interface JavaTerms extends JavaTermsSummary {
  body: ContentBody;
  /** 게시하면 기존 회원에게 다시 동의를 받을지 여부. Java가 생략하면 `true`. */
  reconsentRequired: boolean;
}

type RawTermsSummary = Omit<
  JavaTermsSummary,
  'kind' | 'publishedAt' | 'createdAt' | 'updatedAt' | 'effectiveDate' | 'announcedDate'
> & {
  type: JavaKind;
  publishedAt: JavaTemporal | null;
  createdAt: JavaTemporal;
  updatedAt: JavaTemporal;
  effectiveDate?: JavaTemporal | null;
  announcedDate?: JavaTemporal | null;
};
type RawTerms = RawTermsSummary & Pick<JavaTerms, 'body'> & { reconsentRequired?: boolean };

const normalizeSummary = ({ type, ...raw }: RawTermsSummary): JavaTermsSummary => ({
  ...raw,
  kind: FROM_JAVA_KIND[type],
  publishedAt: javaDateTime(raw.publishedAt),
  createdAt: javaDateTime(raw.createdAt)!,
  updatedAt: javaDateTime(raw.updatedAt)!,
  effectiveDate: javaDate(raw.effectiveDate),
  announcedDate: javaDate(raw.announcedDate),
});

const normalize = (raw: RawTerms): JavaTerms => ({
  ...normalizeSummary(raw),
  body: raw.body,
  reconsentRequired: raw.reconsentRequired ?? true,
});

/** Java 약관 관리 API 호출과 오류 변환 */
@Injectable()
export class TermsJavaClient {
  constructor(@Inject(JavaApiClient) private readonly java: JavaApiClient) {}

  /** 한 종류의 모든 버전을 끝까지 읽는다. */
  async allVersions(kind: TermsKind): Promise<JavaTermsSummary[]> {
    const items: JavaTermsSummary[] = [];
    let page = 0;
    let totalPages: number;
    do {
      const result = await requestData<JavaPage<RawTermsSummary>>(
        this.java,
        'GET',
        `${TERMS}/types/${TO_JAVA_KIND[kind]}/versions?page=${page}&size=${PAGE_SIZE}`,
        undefined,
        TERMS_ERRORS
      );
      items.push(...result.items.map(normalizeSummary));
      totalPages = result.totalPages;
      page++;
    } while (page < totalPages);
    return items;
  }

  get(id: number): Promise<JavaTerms> {
    return this.item('GET', `${TERMS}/${id}`);
  }

  /** 공개된 버전이 없으면 `blocks`가 빈 본문 */
  async draftTemplate(kind: TermsKind): Promise<ContentBody> {
    const result = await requestData<{ content: ContentBody }>(
      this.java,
      'GET',
      `${TERMS}/types/${TO_JAVA_KIND[kind]}/draft-template`,
      undefined,
      TERMS_ERRORS
    );
    return result.content;
  }

  create(
    kind: TermsKind,
    body: { content: ContentBody; effectiveDate?: string | null; reconsentRequired?: boolean }
  ): Promise<JavaTerms> {
    return this.item('POST', `${TERMS}/types/${TO_JAVA_KIND[kind]}/versions`, {
      body: body.content,
      ...(body.effectiveDate ? { effectiveDate: body.effectiveDate } : {}),
      ...(body.reconsentRequired === undefined ? {} : { reconsentRequired: body.reconsentRequired }),
    });
  }

  update(
    id: number,
    data: { content?: ContentBody; effectiveDate?: string | null; reconsentRequired?: boolean },
    rowVersion: number
  ): Promise<JavaTerms> {
    const { content, ...rest } = data;
    return this.item('PATCH', `${TERMS}/${id}`, {
      ...rest,
      ...(content === undefined ? {} : { body: content }),
      rowVersion,
    });
  }

  publish(id: number, rowVersion: number): Promise<JavaTerms> {
    return this.item('PUT', `${TERMS}/${id}/publication`, { rowVersion });
  }

  withdraw(id: number, rowVersion: number): Promise<JavaTerms> {
    return this.item('DELETE', `${TERMS}/${id}/publication?rowVersion=${rowVersion}`);
  }

  async delete(id: number, rowVersion: number): Promise<void> {
    await requestData(this.java, 'DELETE', `${TERMS}/${id}?rowVersion=${rowVersion}`, undefined, TERMS_ERRORS);
  }

  private async item(method: string, path: string, body?: unknown): Promise<JavaTerms> {
    return normalize(await requestData<RawTerms>(this.java, method, path, body, TERMS_ERRORS));
  }
}
