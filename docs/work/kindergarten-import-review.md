---
title: 유치원 수집 데이터 업로드·검수
status: 진행 중
created: 2026-12-27
updated: 2026-12-27
---

# 유치원 수집 데이터 업로드·검수

Jira 티켓 없이 시작한 작업이라 파일 이름에 티켓 번호가 없다. 티켓이 생기면 이름을 바꾼다.

## 목표와 범위 (범위 밖 포함)

- 기획자가 로컬 수집기(`naver-pet-place-ai-scraper`)로 지역별 수집한 JSON을 백오피스에 올려, 전체 데이터를 엑셀표처럼
  보고 확인 필요 항목(⚠️)을 검수한 뒤 반영한다.
- ⚠️가 남아 있어도 반영할 수 있어야 한다. 경고 이력은 반영 후에도 남는다.
- 범위 밖: 수집 실행 자동화(백오피스 트리거), Java 백엔드 반영 엔드포인트 구현(아래 스펙으로 남긴다).

## 단계 (체크리스트 + 완료 기준)

- [x] 업로드·검수 화면 (`/kindergartens/import`): JSON 업로드 → 표 표시, ⚠️ 셀 표시, 요약, ⚠️ 행만 보기, 인라인
      수정(업체명·주소·전화번호), 행 제외, 중복 덮어쓰기/건너뛰기 선택, 반영 전 확인창
- [x] 기존 등록 데이터 중복 확인: `GET /service-admin/schools`를 페이지 순회해 `kindergartenPlaceId` 집합과 비교
- [x] 반영 API 클라이언트 코드 (`POST /service-admin/kindergarten-imports`)
- [x] 서버 반영 API 구현 (BO 서버: 이력·항목 저장, 중복 판정, Java 내부 API 호출)
- [x] OpenAPI 명세(`packages/api-spec/openapi.yaml`)에 반영 API 추가
- [ ] Java 백엔드 `POST /api/v0/platform-admin/kindergarten-imports` 구현 (지도 반영의 마지막 단계)
- [ ] DB 마이그레이션 적용 (`apps/server/drizzle/0007_kindergarten_import.sql`)

## 반영 API 스펙 (서버 구현용)

공통 규약은 [api-conventions.md](../api-conventions.md)를 따른다. 주소는 `/api/v0/admin` 아래다.

### `POST /service-admin/kindergarten-imports`

요청:

```json
{
  "fileName": "구리시.json",
  "duplicatePolicy": "SKIP",
  "items": [
    {
      "data": {
        "id": 1525984241,
        "name": "지금여기서행복하개",
        "tel": "",
        "road_address": "경기도 구리시 …",
        "lat": 37.59,
        "lng": 127.13
      },
      "warningCodes": ["MISSING_PHONE", "NAME_NO_KEYWORD", "NO_PHOTOS", "NO_PRICE"]
    }
  ]
}
```

- `duplicatePolicy`: `SKIP`(기존 장소 ID 건너뜀) | `OVERWRITE`(덮어씀)
- `items[].data`: 수집 원본에 검수 화면 인라인 수정(업체명·주소·전화번호)을 반영한 객체. 서버는 지도 적재
  형식(info_new)으로 변환해 Java 백엔드 Redis `kindergarten:{장소ID}`에 적재한다.
- `items[].warningCodes`: 검수 시점 경고 코드. 서버는 이력과 함께 저장해 나중에 ⚠️만 골라 보완할 수 있게 한다. 경고가
  있어도 반영을 막지 않는다. 단, 장소 ID가 없는 건은 적재 키를 만들 수 없으므로 건너뛰고 `skippedCount`에 센다.
- 누가·언제·어느 파일을 올렸는지 이력을 남긴다(세션 사용자, 파일 이름, 건수, 경고 건수).

응답 (200):

```json
{
  "importId": "1",
  "requestedCount": 38,
  "importedCount": 30,
  "overwrittenCount": 0,
  "skippedCount": 8,
  "warningCount": 12
}
```

지도 반영 경로 결정 (2026-12-27): BO 서버는 Redis에 직접 쓰지 않는다. BO에 Redis 연결이 없고, Java
`KindergartenRedisLoader`가 기동 시 Redis를 비우고 info_new.json으로 다시 채우므로 직접 쓰면 재기동 때 사라진다. 대신 BO
서버가 기존 내부 API 패턴(`X-Backoffice-Api-Key`)으로 Java `POST /api/v0/platform-admin/kindergarten-imports`를
호출한다. BO는 호출 전에 이력·항목을 BO DB (`kindergarten_import`, `kindergarten_import_item`)에 남기고, Java 호출이
실패하면 이력을 FAILED로 표시하고 502 `KINDERGARTEN_IMPORT_FAILED`를 반환한다. 성공한 것처럼 만들지 않는다.

Java 쪽 필요 작업:

- `POST /api/v0/platform-admin/kindergarten-imports` 엔드포인트. 요청은
  `{ importId, duplicatePolicy, items: [{ placeId, data }] }`.
- `data`를 지도 적재 형식(info_new)으로 변환해 Redis `kindergarten:{장소ID}`에 적재한다.
- 재기동 생존 보장: info_new 원본 갱신 또는 로더가 반영분을 함께 읽도록 통합해야 한다. 이게 없으면 반영분이 재기동 때
  사라진다.
- 중복 판정은 BO가 이미 했으므로 Java는 받은 항목을 그대로 적재하면 된다.

## 검증 기록 (항목 / 실행 명령 / 결과)

| 항목                  | 실행 명령                        | 결과                                  |
| --------------------- | -------------------------------- | ------------------------------------- |
| 검수 로직 단위 테스트 | `pnpm --filter @daeng/web test`  | 아래 PR 본문 참고                     |
| 린트                  | `pnpm --filter @daeng/web lint`  | 아래 PR 본문 참고                     |
| 빌드·타입체크         | `pnpm --filter @daeng/web build` | 아래 PR 본문 참고                     |
| 실제 반영             | 미실행                           | Java 반영 엔드포인트가 없어 실행 불가 |

## 남은 결정·후속 작업

- Java 반영 엔드포인트 구현 담당 결정 (스펙은 위 참고)
- 반영 이력 조회 화면 필요 여부
- 사진·영업시간·가격 셀 인라인 수정 범위 확대 여부

## 변경 기록 (날짜 — 무엇을 → 무엇으로, 이유)

- 2026-12-27 — 작업 시작. 수집 실행은 기획자 로컬, 업로드·검수·반영은 백오피스로 확정.
- 2026-12-28 — 반영 경로 JSON 본문 제한을 16MB로 상향(최대 5,000건 × 건당 약 3KiB). 기본 제한(100KiB)에서는 300건
  파일부터 거부됐다. 다른 경로는 기본 제한 유지.
