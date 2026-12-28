import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { ApiException } from '../common/api-error.js';
import { DatabaseService } from '../database/database.service.js';
import { kindergartenImportItems, kindergartenImports, type MemberRow } from '../database/schema.js';
import { JavaApiClient } from '../java-api/java-api.client.js';
import { ServiceDatabaseService } from '../service-database/service-database.service.js';
import { planImport, summarizeImport, type DuplicatePolicy, type ImportItemInput } from './kindergarten-import.js';
import { queryRows } from './query-rows.js';

export interface KindergartenImportRequest {
  fileName: string;
  duplicatePolicy: DuplicatePolicy;
  items: ImportItemInput[];
}

/**
 * 수집 데이터 반영. BO DB에 이력·항목을 먼저 남기고, 지도 반영은 Java 내부 API에 맡긴다.
 * BO는 Redis에 직접 쓰지 않는다. Java 로더가 기동 시 Redis를 비우고 info_new.json으로 다시 채우므로
 * 직접 쓰면 재기동 때 사라진다. Java 호출이 실패하면 이력을 FAILED로 남기고 오류를 반환한다.
 */
@Injectable()
export class KindergartenImportService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(ServiceDatabaseService) private readonly service: ServiceDatabaseService,
    @Inject(JavaApiClient) private readonly javaApi: JavaApiClient
  ) {}

  async importKindergartens(actor: MemberRow, request: KindergartenImportRequest) {
    const existingPlaceIds = await this.existingPlaceIds();
    const planned = planImport(request.items, existingPlaceIds, request.duplicatePolicy);
    const summary = summarizeImport(planned);

    const [inserted] = await this.database.db
      .insert(kindergartenImports)
      .values({
        fileName: request.fileName,
        duplicatePolicy: request.duplicatePolicy,
        status: 'PENDING',
        actorMemberId: actor.id,
        actorEmail: actor.email,
        ...summary,
      })
      .$returningId();
    const importId = inserted.id;

    if (planned.length > 0) {
      await this.database.db.insert(kindergartenImportItems).values(
        planned.map((item) => ({
          importId,
          placeId: item.placeId,
          result: item.result,
          warningCodes: item.warningCodes,
          data: item.data,
        }))
      );
    }

    const toApply = planned.filter((item) => item.result !== 'SKIPPED');
    try {
      if (toApply.length > 0) {
        await this.javaApi.importKindergartens({
          importId: String(importId),
          duplicatePolicy: request.duplicatePolicy,
          items: toApply.map((item) => ({ placeId: item.placeId, data: item.data })),
        });
      }
    } catch (error) {
      await this.database.db
        .update(kindergartenImports)
        .set({
          status: 'FAILED',
          failureReason: error instanceof Error ? error.message.slice(0, 255) : 'Java API 호출 실패',
          completedAt: new Date(),
        })
        .where(eq(kindergartenImports.id, importId));
      throw new ApiException(
        502,
        'KINDERGARTEN_IMPORT_FAILED',
        '지도 반영에 실패했습니다. 반영 이력은 남았으니 잠시 후 다시 시도해 주세요.'
      );
    }

    await this.database.db
      .update(kindergartenImports)
      .set({ status: 'SUCCEEDED', completedAt: new Date() })
      .where(eq(kindergartenImports.id, importId));

    return { importId: String(importId), ...summary };
  }

  /** 기존 등록 유치원과 이전에 반영 성공한 항목의 장소 ID를 모은다. */
  private async existingPlaceIds(): Promise<Set<string>> {
    const [schoolRows, previousRows] = await Promise.all([
      queryRows<{ kindergartenPlaceId: string | null }>(
        this.service,
        sql`SELECT kindergarten_place_id AS kindergartenPlaceId FROM tb_school WHERE kindergarten_place_id IS NOT NULL`
      ),
      this.database.db
        .select({ placeId: kindergartenImportItems.placeId })
        .from(kindergartenImportItems)
        .innerJoin(kindergartenImports, eq(kindergartenImportItems.importId, kindergartenImports.id))
        .where(
          sql`${kindergartenImports.status} = 'SUCCEEDED' AND ${kindergartenImportItems.result} IN ('IMPORTED', 'OVERWRITTEN') AND ${kindergartenImportItems.placeId} IS NOT NULL`
        ),
    ]);
    const placeIds = new Set<string>();
    for (const row of schoolRows) if (row.kindergartenPlaceId) placeIds.add(row.kindergartenPlaceId);
    for (const row of previousRows) if (row.placeId) placeIds.add(row.placeId);
    return placeIds;
  }
}
