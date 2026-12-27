import { Inject, Injectable } from '@nestjs/common';
import { ApiException } from '../common/api-error.js';

export const JAVA_API_CONFIG = Symbol('JAVA_API_CONFIG');

export interface JavaApiConfig {
  baseUrl: string;
  apiKey: string;
}

const API_KEY_HEADER = 'X-Backoffice-Api-Key';
const TIMEOUT_MS = 10_000;

/**
 * 쓰기가 끝난 뒤 BO가 Java 응답에서 쓰는 값. 화면용 상세는 서비스 DB에서 다시 읽으므로 나머지 필드는 읽지 않는다.
 * 쓰기는 이미 반영된 뒤라 응답 모양이 달라졌다는 이유로 실패로 바꾸지 않는다.
 */
export interface InquiryOperation {
  /** 이 요청을 처리하기 직전의 담당자 팀원 ID. Java가 행 잠금 안에서 읽은 값이다. 없으면 null. */
  previousAssigneeId: number | null;
}

/** Java가 돌려주는 오류 코드를 명세의 BO 오류로 옮긴다. 그 밖의 오류는 예상하지 못한 실패로 던진다. */
const KNOWN_ERRORS: Record<string, () => ApiException> = {
  'INQUIRY-404-1': () => new ApiException(404, 'INQUIRY_NOT_FOUND', '문의를 찾을 수 없습니다.'),
  'INQUIRY-409-1': () => new ApiException(409, 'INQUIRY_RESOLVED', '해결 완료된 문의라 변경할 수 없습니다.'),
  'INQUIRY-409-2': () =>
    new ApiException(409, 'INQUIRY_ASSIGNEE_CHANGED', '담당자가 바뀌었습니다. 최신 내용을 확인해 주세요.'),
};

@Injectable()
export class JavaApiClient {
  constructor(@Inject(JAVA_API_CONFIG) private readonly config: JavaApiConfig) {}

  assign(inquiryId: number, memberId: number, expectedAssigneeId: number | null): Promise<InquiryOperation> {
    return this.request('POST', `/${inquiryId}/assignee`, { memberId, expectedAssigneeId });
  }

  release(inquiryId: number, memberId: number): Promise<InquiryOperation> {
    return this.request('DELETE', `/${inquiryId}/assignee?memberId=${memberId}`);
  }

  restore(inquiryId: number, memberId: number): Promise<InquiryOperation> {
    return this.request('POST', `/${inquiryId}/assignee/restore`, { memberId });
  }

  reply(inquiryId: number, memberId: number, body: string): Promise<InquiryOperation> {
    return this.request('POST', `/${inquiryId}/replies`, { memberId, body });
  }

  /**
   * 수집 유치원 지도 반영. Java가 Redis 적재와 재기동 생존(info_new 원본 갱신 또는 로더 통합)을 책임진다.
   * 엔드포인트 스펙은 docs/work/kindergarten-import-review.md 참고.
   */
  async importKindergartens(body: {
    importId: string;
    duplicatePolicy: 'SKIP' | 'OVERWRITE';
    items: { placeId: string | null; data: Record<string, unknown> }[];
  }): Promise<void> {
    await this.requestJava('POST', '/api/v0/platform-admin/kindergarten-imports', body);
  }

  private async request(method: string, path: string, body?: unknown): Promise<InquiryOperation> {
    const payload = await this.requestJava(method, `/api/v0/platform-admin/inquiries${path}`, body, KNOWN_ERRORS);
    const previous = (payload as { data?: { previousAssigneeId?: unknown } } | undefined)?.data?.previousAssigneeId;
    return { previousAssigneeId: typeof previous === 'number' ? previous : null };
  }

  /** Java 전송과 오류 파싱을 공유하고 도메인별 오류 코드는 호출자가 지정한다. */
  async requestJava(
    method: string,
    path: string,
    body?: unknown,
    knownErrors: Record<string, () => ApiException> = {}
  ): Promise<unknown> {
    const response = await fetch(`${this.config.baseUrl}${path}`, {
      method,
      headers: {
        [API_KEY_HEADER]: this.config.apiKey,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const code = (payload as { code?: unknown } | undefined)?.code;
      const known = typeof code === 'string' ? knownErrors[code] : undefined;
      if (known) throw known();
      // 응답 본문(Java 내부 메시지)은 오류에 싣지 않는다.
      throw new Error(`Java API failed: ${method} ${path.split('?')[0]} -> ${response.status} ${String(code)}`);
    }
    return payload;
  }
}
