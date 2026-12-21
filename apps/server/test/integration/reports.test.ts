import 'reflect-metadata';
import { createServer, type Server } from 'node:http';
import { Logger, type INestApplication } from '@nestjs/common';
import { and, eq, like } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { DatabaseService } from '../../src/database/database.service.js';
import { changeLogs, members, type MemberRole } from '../../src/database/schema.js';
import { INQUIRY_IMAGE_BASE_URL } from '../../src/inquiries/inquiries.config.js';
import { JAVA_API_CONFIG, JavaApiClient } from '../../src/java-api/java-api.client.js';
import { ReportReader } from '../../src/reports/report-reader.js';
import { ReportsController } from '../../src/reports/reports.controller.js';
import { ReportsService } from '../../src/reports/reports.service.js';
import {
  SERVICE_DATABASE_CONFIG,
  ServiceDatabaseService,
} from '../../src/service-database/service-database.service.js';
import { ORIGIN, startAuthApp } from '../support/auth-app.js';
import { expectMatchesSpec, OpenApiContract } from '../support/openapi-contract.js';
import { ReportFixture } from '../support/report-fixture.js';
import { ServiceFixture, type FixtureUser } from '../support/service-fixture.js';
import { deleteTestRun, hasDatabase, readTestDatabaseConfig } from '../support/test-database.js';

const RUN = `vitest-rep-${Date.now()}`;
const TAG = `T${String(Date.now()).slice(-8)}`;
const IMAGE_BASE = 'https://images.test';
const email = (name: string) => `${RUN}-${name}@example.com`;
const kst = (text: string) => new Date(`${text.replace(' ', 'T')}+09:00`);
const hoursFromNow = (hours: number) => new Date(Math.floor(Date.now() / 1000) * 1000 + hours * 3_600_000);

describe.skipIf(!hasDatabase)('report operations (real database, fake Java)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let database: DatabaseService;
  let contract: OpenApiContract;
  let service: ServiceFixture;
  let fixture: ReportFixture;
  let java: Server;
  let javaReply: () => Promise<{ status: number; body: unknown }>;
  const javaCalls: Array<{ method?: string; url?: string; key?: unknown; body: unknown }> = [];
  const cookies = {} as Record<'admin' | 'operator' | 'viewer', string>;
  const memberIds = {} as Record<'admin' | 'operator' | 'viewer', number>;
  let author: FixtureUser;
  let reporterA: FixtureUser;
  let reporterB: FixtureUser;
  let withdrawn: FixtureUser;
  let sequence = 0;

  const call = async (
    method: 'get' | 'post',
    path: string,
    specPath: string,
    body?: unknown,
    cookie?: string | null
  ) => {
    const session = cookie === undefined ? cookies.operator : cookie;
    const response = await fetch(`${baseUrl}/api/v0/admin${path}`, {
      method: method.toUpperCase(),
      headers: {
        origin: ORIGIN,
        ...(session ? { cookie: session } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    await expectMatchesSpec(contract, response, { method, path: specPath });
    return response;
  };
  const detail = async (id: number) => {
    const response = await call('get', `/reports/${id}`, '/reports/{id}');
    expect(response.status).toBe(200);
    return response.json();
  };
  const list = async (query: Record<string, string>) => {
    const response = await call('get', `/reports?${new URLSearchParams(query)}`, '/reports');
    expect(response.status).toBe(200);
    return response.json();
  };
  const idsOf = async (query: Record<string, string>) =>
    (await list(query)).items.map((item: { id: number }) => item.id) as number[];
  const newUser = () => service.addUser(`u${++sequence}`);

  const addCase = (values: Record<string, unknown>) =>
    fixture.insert('report_case', {
      status: 'RECEIVED',
      first_reported_at: kst('2026-10-01 10:00:00'),
      last_reported_at: kst('2026-10-01 10:00:00'),
      ...values,
    });
  const addReviewCase = async (values: Record<string, unknown> = {}, writer: FixtureUser = author) => {
    const reviewId = await fixture.insert('kindergarten_app_review', {
      author_id: writer.pk,
      rating: 2,
      content: `리뷰 본문 ${TAG}`,
    });
    const caseId = await addCase({
      target_type: 'REVIEW',
      target_id: reviewId,
      target_user_id: writer.pk,
      snapshot_school_name: '해피독 유치원',
      snapshot_rating: 2,
      snapshot_content: `리뷰 본문 ${TAG}`,
      snapshot_written_at: kst('2026-09-30 09:00:00'),
      snapshot_review_image_keys: JSON.stringify([]),
      ...values,
    });
    return { caseId, reviewId };
  };
  const addReviewReport = (
    target: { caseId: number; reviewId: number },
    reporter: FixtureUser | null,
    reason: string,
    createdAt: Date,
    values: Record<string, unknown> = {}
  ) =>
    fixture.insert('kindergarten_app_review_report', {
      review_id: target.reviewId,
      case_id: target.caseId,
      reporter_id: reporter?.pk ?? null,
      reason,
      created_at: createdAt,
      ...values,
    });
  const addNeighborReport = (
    caseId: number,
    target: 'PROFILE' | 'BUBBLE',
    reporter: FixtureUser | null,
    reason: string,
    values: Record<string, unknown> = {}
  ) =>
    fixture.insert('neighbor_report', {
      case_id: caseId,
      target,
      reporter_user_id: reporter?.pk ?? null,
      reason_code: reason,
      snapshot_pet_name: '보리',
      status: 'RECEIVED',
      created_at: kst('2026-10-01 10:00:00'),
      ...values,
    });
  const addProfileCase = async (values: Record<string, unknown> = {}) => {
    const owner = await newUser();
    const petId = await fixture.insert('pet', { user_id: owner.pk, name: '보리', profile_image: 'pet/a.jpg' });
    const exposureId = await fixture.insert('neighbor_exposure', { user_id: owner.pk, enabled: 1 });
    const caseId = await addCase({
      target_type: 'NEIGHBOR_PROFILE',
      target_id: petId,
      target_user_id: owner.pk,
      snapshot_pet_name: `보리${TAG}`,
      snapshot_pet_age: 3,
      snapshot_pet_breed: '푸들',
      snapshot_pet_gender: 'MALE',
      snapshot_pet_image: 'pet/a.jpg',
      ...values,
    });
    const firstReportId = await addNeighborReport(caseId, 'PROFILE', reporterA, 'PROFILE_AD', {
      snapshot_pet_image: 'pet/a.jpg',
    });
    return { owner, petId, exposureId, caseId, firstReportId };
  };
  const addBubbleCase = async (expiresAt: Date | null, isRowPresent = true) => {
    const owner = await newUser();
    const exposureId = await fixture.insert('neighbor_exposure', { user_id: owner.pk, enabled: 1 });
    const bubbleId = await fixture.insert('neighbor_bubble', {
      user_id: owner.pk,
      content: '같이 산책해요',
      created_at: hoursFromNow(-1),
      expires_at: expiresAt ?? hoursFromNow(-1),
    });
    if (!isRowPresent) await fixture.remove('neighbor_bubble', bubbleId);
    const caseId = await addCase({
      target_type: 'NEIGHBOR_BUBBLE',
      target_id: bubbleId,
      target_user_id: owner.pk,
      snapshot_pet_name: '콩이',
      snapshot_content: `같이 산책해요 ${TAG}`,
      snapshot_written_at: expiresAt && new Date(expiresAt.getTime() - 24 * 3_600_000),
      snapshot_expires_at: expiresAt,
    });
    await addNeighborReport(caseId, 'BUBBLE', reporterA, 'BUBBLE_ABUSIVE');
    return { owner, exposureId, bubbleId, caseId };
  };
  const addHandled = (caseId: number, action: string, createdAt: Date, values: Record<string, unknown> = {}) =>
    fixture.insert('report_case_history', {
      case_id: caseId,
      kind: 'HANDLED',
      previous_status: 'RECEIVED',
      next_status: action === 'NO_ACTION' ? 'NO_ACTION' : 'ACTION_TAKEN',
      action,
      handled_by_member_id: memberIds.operator,
      notified_reporter_count: 1,
      author_notified: action === 'NO_ACTION' ? 0 : 1,
      created_at: createdAt,
      ...values,
    });

  beforeAll(async () => {
    contract = await OpenApiContract.load();
    const config = readTestDatabaseConfig();
    service = await ServiceFixture.create(config, RUN);
    fixture = await ReportFixture.create(service);
    java = createServer((request, response) => {
      let raw = '';
      request.on('data', (chunk) => (raw += chunk));
      request.on('end', () => {
        javaCalls.push({
          method: request.method,
          url: request.url,
          key: request.headers['x-backoffice-api-key'],
          body: JSON.parse(raw),
        });
        void javaReply().then(({ status, body }) => {
          response.writeHead(status, { 'content-type': 'application/json' });
          response.end(JSON.stringify(body));
        });
      });
    });
    await new Promise<void>((resolve) => java.listen(0, '127.0.0.1', resolve));
    const { port } = java.address() as { port: number };
    ({ app, baseUrl, database } = await startAuthApp(config, email, undefined, {
      controllers: [ReportsController],
      providers: [
        { provide: SERVICE_DATABASE_CONFIG, useValue: config },
        { provide: JAVA_API_CONFIG, useValue: { baseUrl: `http://127.0.0.1:${port}`, apiKey: 'report-key' } },
        { provide: INQUIRY_IMAGE_BASE_URL, useValue: IMAGE_BASE },
        ServiceDatabaseService,
        JavaApiClient,
        ReportReader,
        ReportsService,
      ],
    }));
    for (const [name, role] of [
      ['admin', 'SUPER_ADMIN'],
      ['operator', 'OPERATOR'],
      ['viewer', 'VIEWER'],
    ] as Array<['admin' | 'operator' | 'viewer', MemberRole]>) {
      await database.db.insert(members).values({
        email: email(name),
        role,
        status: 'ACTIVE',
        displayName: `신${Date.now() % 100_000}${name.slice(0, 2)}`,
        jobRole: 'PM',
        lastLoginAt: new Date(),
      });
      const [row] = await database.db
        .select()
        .from(members)
        .where(eq(members.email, email(name)));
      memberIds[name] = row!.id;
      const login = await fetch(`${baseUrl}/api/v0/admin/auth/dev-login`, {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': 'application/json' },
        body: JSON.stringify({ email: email(name) }),
      });
      cookies[name] = login.headers
        .getSetCookie()
        .find((value) => value.startsWith('session='))!
        .split(';')[0]!;
    }
    author = await service.addUser('author');
    reporterA = await service.addUser('reporter-a');
    reporterB = await service.addUser('reporter-b');
    withdrawn = await service.addUser('withdrawn');
    await fixture.update('user', withdrawn.pk, { status: 'WITHDRAWN' });
  });

  afterAll(async () => {
    await database?.db.delete(changeLogs).where(like(changeLogs.actorEmail, `${RUN}%`));
    if (database) await deleteTestRun(database, RUN);
    await fixture?.clean();
    await service?.close();
    await app?.close();
    if (java) await new Promise<void>((resolve) => java.close(() => resolve()));
  });

  beforeEach(() => {
    javaCalls.length = 0;
    javaReply = async () => ({ status: 500, body: {} });
  });

  test('only super admins and operators can read or handle reports', async () => {
    const target = await addReviewCase();
    await addReviewReport(target, reporterA, 'OTHER', kst('2026-10-01 10:00:00'));
    const body = { action: 'NO_ACTION', violationReason: null, memo: null };
    for (const [cookie, status] of [
      [null, 401],
      [cookies.viewer, 403],
    ] as const) {
      const id = target.caseId;
      expect((await call('get', '/reports', '/reports', undefined, cookie)).status).toBe(status);
      expect((await call('get', '/reports/counts', '/reports/counts', undefined, cookie)).status).toBe(status);
      expect((await call('get', `/reports/${id}`, '/reports/{id}', undefined, cookie)).status).toBe(status);
      expect((await call('get', `/reports/${id}/adjacent`, '/reports/{id}/adjacent', undefined, cookie)).status).toBe(
        status
      );
      expect((await call('post', `/reports/${id}/actions`, '/reports/{id}/actions', body, cookie)).status).toBe(status);
    }
    expect(javaCalls).toHaveLength(0);
    expect((await call('get', `/reports/${target.caseId}`, '/reports/{id}', undefined, cookies.admin)).status).toBe(
      200
    );
  });

  describe('list', () => {
    const key = `목록${TAG}`;
    const ids = {} as Record<'old' | 'tieLow' | 'tieHigh' | 'handled' | 'profile', number>;
    const targetIds = {} as Record<'old' | 'profile', number>;
    let total: { received: number; actionTaken: number; noAction: number; total: number };

    beforeAll(async () => {
      const before = await (await call('get', '/reports/counts', '/reports/counts')).json();
      const old = await addReviewCase({
        snapshot_content: `${key} 첫 줄\n둘째 줄 100%`,
        last_reported_at: kst('2026-10-10 00:00:00'),
      });
      await addReviewReport(old, reporterA, 'ADVERTISEMENT', kst('2026-10-05 23:59:59'));
      await addReviewReport(old, reporterB, 'OTHER', kst('2026-10-10 00:00:00'));
      const tieLow = await addReviewCase({ snapshot_content: key, last_reported_at: kst('2026-10-11 10:00:00') });
      await addReviewReport(tieLow, withdrawn, 'UNRELATED', kst('2026-10-11 10:00:00'));
      const tieHigh = await addReviewCase({ snapshot_content: key, last_reported_at: kst('2026-10-11 10:00:00') });
      await addReviewReport(tieHigh, null, 'REPETITIVE', kst('2026-10-11 10:00:00'));
      const handled = await addReviewCase({
        snapshot_content: key,
        status: 'NO_ACTION',
        last_reported_at: kst('2026-10-12 10:00:00'),
      });
      const first = await addHandled(handled.caseId, 'NO_ACTION', kst('2026-10-11 10:00:00'), {
        handled_by_member_id: memberIds.admin,
      });
      const second = await addHandled(handled.caseId, 'NO_ACTION', kst('2026-10-13 10:00:00'));
      for (const [reporter, reason, history] of [
        [reporterA, 'ADVERTISEMENT', first],
        [reporterB, 'ADVERTISEMENT', first],
        [withdrawn, 'OTHER', second],
      ] as const) {
        await addReviewReport(handled, reporter, reason, kst('2026-10-10 10:00:00'), {
          status: 'NO_ACTION',
          handled_history_id: history,
        });
      }
      const profile = await addProfileCase({
        snapshot_pet_name: `${key}보리`,
        last_reported_at: kst('2026-10-09 10:00:00'),
      });
      Object.assign(ids, {
        old: old.caseId,
        tieLow: tieLow.caseId,
        tieHigh: tieHigh.caseId,
        handled: handled.caseId,
        profile: profile.caseId,
      });
      Object.assign(targetIds, { old: old.reviewId, profile: profile.petId });
      const after = await (await call('get', '/reports/counts', '/reports/counts')).json();
      total = {
        received: after.received - before.received,
        actionTaken: after.actionTaken - before.actionTaken,
        noAction: after.noAction - before.noAction,
        total: after.total - before.total,
      };
    });

    test('sorts by last report and then by number, and pages', async () => {
      expect(await idsOf({ keyword: key })).toEqual([ids.handled, ids.tieHigh, ids.tieLow, ids.old, ids.profile]);
      const page = await list({ keyword: key, page: '2', size: '2' });
      expect(page).toMatchObject({ page: 2, size: 2, totalItems: 5, totalPages: 3 });
      expect(page.items.map((item: { id: number }) => item.id)).toEqual([ids.tieLow, ids.old]);
    });

    test('sorts oldest first and keeps the higher number first on ties', async () => {
      const sorted = await idsOf({ keyword: key, sort: 'OLDEST' });
      expect(sorted).toEqual([ids.profile, ids.old, ids.tieHigh, ids.tieLow, ids.handled]);
    });

    test('counts targets by status', () => {
      expect(total).toEqual({ received: 4, actionTaken: 0, noAction: 1, total: 5 });
    });

    test('summarizes pending reports, or only those in the last handling', async () => {
      const { items } = await list({ keyword: key });
      const item = (id: number) => items.find((row: { id: number }) => row.id === id);
      expect(item(ids.old)).toMatchObject({
        targetName: '해피독 유치원',
        summary: `${key} 첫 줄`,
        mainReason: 'OTHER',
        reportCount: 2,
        handler: null,
        lastReportedAt: '2026-10-09T15:00:00.000Z',
      });
      expect(item(ids.handled)).toMatchObject({
        mainReason: 'OTHER',
        reportCount: 1,
        handler: { id: memberIds.operator, jobRole: 'PM' },
      });
      expect(item(ids.profile)).toMatchObject({ targetName: `${key}보리`, summary: `${key}보리 · 3살` });
    });

    test('filters by status, type, reason category and inclusive KST period', async () => {
      expect(await idsOf({ keyword: key, status: 'NO_ACTION' })).toEqual([ids.handled]);
      expect(await idsOf({ keyword: key, targetType: 'NEIGHBOR_PROFILE' })).toEqual([ids.profile]);
      expect(await idsOf({ keyword: key, reasonCategory: 'ADVERTISEMENT' })).toEqual([
        ids.handled,
        ids.old,
        ids.profile,
      ]);
      expect(await idsOf({ keyword: key, from: '2026-10-05', to: '2026-10-05' })).toEqual([ids.old]);
      expect(await idsOf({ keyword: key, from: '2026-10-06', to: '2026-10-09' })).toEqual([]);
      expect(await idsOf({ keyword: key, from: '2026-10-11' })).toEqual([ids.tieHigh, ids.tieLow]);
    });

    test('searches people, content and prefixed numbers without wildcards', async () => {
      expect(await idsOf({ keyword: '둘째 줄 100%', targetType: 'REVIEW' })).toContain(ids.old);
      expect(await idsOf({ keyword: `${key}%줄` })).toEqual([]);
      expect(await idsOf({ keyword: reporterB.email })).toEqual([]);
      expect(await idsOf({ keyword: author.email.toUpperCase(), size: '100' })).toContain(ids.tieLow);
      expect(await idsOf({ keyword: withdrawn.email })).toEqual([]);
      expect(await idsOf({ keyword: `#${ids.old}`, size: '100' })).toContain(ids.old);
      expect(await idsOf({ keyword: `r-${targetIds.old}`, size: '100' })).toContain(ids.old);
      expect(await idsOf({ keyword: `D-${targetIds.profile}`, size: '100' })).toContain(ids.profile);
      expect(await idsOf({ keyword: `B-${targetIds.old}`, size: '100' })).not.toContain(ids.old);
    });

    test('adjacent follows the filtered list order', async () => {
      const adjacent = async (id: number, query: Record<string, string>) =>
        (await call('get', `/reports/${id}/adjacent?${new URLSearchParams(query)}`, '/reports/{id}/adjacent')).json();
      expect(await adjacent(ids.tieHigh, { keyword: key })).toEqual({ prevId: ids.handled, nextId: ids.tieLow });
      expect(await adjacent(ids.tieLow, { keyword: key })).toEqual({ prevId: ids.tieHigh, nextId: ids.old });
      expect(await adjacent(ids.handled, { keyword: key })).toEqual({ prevId: null, nextId: ids.tieHigh });
      expect(await adjacent(ids.profile, { keyword: key })).toEqual({ prevId: ids.old, nextId: null });
      expect(await adjacent(ids.handled, { keyword: key, status: 'RECEIVED' })).toEqual({
        prevId: null,
        nextId: ids.tieHigh,
      });
      expect(await adjacent(ids.handled, { keyword: key, status: 'NO_ACTION' })).toEqual({
        prevId: null,
        nextId: null,
      });
      const oldest = { keyword: key, sort: 'OLDEST' };
      expect(await adjacent(ids.profile, oldest)).toEqual({ prevId: null, nextId: ids.old });
      expect(await adjacent(ids.tieHigh, oldest)).toEqual({ prevId: ids.old, nextId: ids.tieLow });
      expect(await adjacent(ids.tieLow, oldest)).toEqual({ prevId: ids.tieHigh, nextId: ids.handled });
      expect(await adjacent(ids.handled, oldest)).toEqual({ prevId: ids.tieLow, nextId: null });
      expect((await call('get', '/reports/2000000000/adjacent', '/reports/{id}/adjacent')).status).toBe(404);
    });

    test('keeps the list available when a case has no report matching its status', async () => {
      const keyword = `불일치${TAG}`;
      const target = await addReviewCase({ snapshot_content: keyword });
      await addReviewReport(target, reporterA, 'ADVERTISEMENT', kst('2026-10-01 10:00:00'), { status: 'NO_ACTION' });
      expect((await list({ keyword })).items).toMatchObject([
        { id: target.caseId, status: 'RECEIVED', mainReason: 'ADVERTISEMENT', reportCount: 1 },
      ]);
    });

    test('rejects invalid queries', async () => {
      for (const query of ['status=DONE', 'from=2026-10-02&to=2026-10-01', 'from=2026-02-30', 'size=101', 'page=0'])
        expect((await call('get', `/reports?${query}`, '/reports')).status, query).toBe(400);
      expect((await call('get', '/reports/0', '/reports/{id}')).status).toBe(400);
      expect((await call('get', '/reports/2000000000', '/reports/{id}')).status).toBe(404);
    });
  });

  describe('detail', () => {
    test('returns the first snapshot, every report, reopening and the author', async () => {
      const writer = await newUser();
      const target = await addReviewCase(
        {
          snapshot_currently_attending: 0,
          snapshot_review_image_keys: JSON.stringify(['review/1.jpg', 'review/2.jpg']),
        },
        writer
      );
      const handledId = await addHandled(target.caseId, 'NO_ACTION', kst('2026-10-02 10:00:00'), { memo: '문제 없음' });
      await addReviewReport(target, withdrawn, 'ADVERTISEMENT', kst('2026-10-01 10:00:00'), {
        status: 'NO_ACTION',
        handled_history_id: handledId,
      });
      const reopened = await addReviewReport(target, reporterA, 'OTHER', kst('2026-10-03 10:00:00'), {
        detail: '욕설이 있어요',
      });
      await addReviewReport(target, null, 'ADVERTISEMENT', kst('2026-10-04 10:00:00'));
      await fixture.insert('report_case_history', {
        case_id: target.caseId,
        kind: 'REOPENED',
        previous_status: 'NO_ACTION',
        next_status: 'RECEIVED',
        reopened_report_id: reopened,
        created_at: kst('2026-10-03 10:00:00'),
      });
      const other = await addReviewCase({ status: 'RECEIVED' }, writer);
      await addReviewReport(other, reporterA, 'OTHER', kst('2026-10-03 10:00:00'));
      await addHandled(other.caseId, 'DELETE_REVIEW', kst('2026-10-02 10:00:00'));

      const body = await detail(target.caseId);
      expect(body).toMatchObject({
        status: 'RECEIVED',
        targetState: 'VISIBLE',
        hiddenReporterCount: 0,
        snapshot: {
          type: 'REVIEW',
          rating: 2,
          writtenAt: '2026-09-30T00:00:00.000Z',
          isCurrentlyAttending: false,
          imageUrls: [`${IMAGE_BASE}/review/1.jpg`, `${IMAGE_BASE}/review/2.jpg`],
        },
        reasonCounts: [
          { reason: 'ADVERTISEMENT', count: 2 },
          { reason: 'OTHER', count: 1 },
        ],
        modifiedAt: null,
        isModifiedAfterReport: false,
        availableActions: ['DELETE_REVIEW', 'NO_ACTION'],
        pendingReportCount: 2,
        notifiableReporterCount: 1,
        result: null,
        author: { name: writer.name, email: writer.email, reportedTargetCount: 2 },
      });
      expect(body.author).not.toHaveProperty('actionTakenTargetCount');
      expect(body.reports.map((report: { reporterName: string | null }) => report.reporterName)).toEqual([
        null,
        reporterA.name,
        null,
      ]);
      expect(body.reports[1]).toMatchObject({ id: reopened, detail: '욕설이 있어요', status: 'RECEIVED' });
      expect(body.histories).toMatchObject([
        { type: 'REOPENED', previousStatus: 'NO_ACTION', reporterName: reporterA.name },
        {
          type: 'HANDLED',
          action: 'NO_ACTION',
          noActionReason: null,
          memo: '문제 없음',
          handler: { id: memberIds.operator },
        },
      ]);
    });

    test('current content shows what an action would remove', async () => {
      const review = await addReviewCase();
      await addReviewReport(review, reporterA, 'OTHER', kst('2026-10-01 10:00:00'));
      await fixture.update('kindergarten_app_review', review.reviewId, { rating: 4, content: '고친 본문' });
      await fixture.insert('kindergarten_app_review_image', {
        review_id: review.reviewId,
        s3_key: 'review/b.jpg',
        display_order: 1,
      });
      await fixture.insert('kindergarten_app_review_image', {
        review_id: review.reviewId,
        s3_key: 'review/a.jpg',
        display_order: 0,
      });
      expect(await detail(review.caseId)).toMatchObject({
        snapshot: { content: `리뷰 본문 ${TAG}` },
        current: {
          type: 'REVIEW',
          rating: 4,
          content: '고친 본문',
          imageUrls: [`${IMAGE_BASE}/review/a.jpg`, `${IMAGE_BASE}/review/b.jpg`],
        },
      });
      await fixture.update('kindergarten_app_review', review.reviewId, { deleted_at: kst('2026-10-02 10:00:00') });
      expect((await detail(review.caseId)).current).toBeNull();

      const { caseId, petId } = await addProfileCase();
      await fixture.update('pet', petId, { name: '보리보리', profile_image: 'pet/b.jpg' });
      expect((await detail(caseId)).current).toEqual({
        type: 'NEIGHBOR_PROFILE',
        petName: '보리보리',
        petImageUrl: `${IMAGE_BASE}/pet/b.jpg`,
      });
      await fixture.update('pet', petId, { profile_image: '' });
      expect((await detail(caseId)).current).toMatchObject({ petImageUrl: null });

      const bubble = await addBubbleCase(hoursFromNow(5));
      expect((await detail(bubble.caseId)).current).toEqual({
        type: 'NEIGHBOR_BUBBLE',
        content: '같이 산책해요',
        writtenAt: expect.any(String),
        expiresAt: hoursFromNow(5).toISOString(),
      });
      await fixture.remove('neighbor_bubble', bubble.bubbleId);
      expect((await detail(bubble.caseId)).current).toBeNull();
    });

    test('a review edited after the first pending report can still be deleted', async () => {
      const target = await addReviewCase();
      const firstId = await addReviewReport(target, reporterA, 'OTHER', kst('2026-10-01 10:00:00'));
      await fixture.update('kindergarten_app_review', target.reviewId, { updated_at: kst('2026-10-02 10:00:00') });
      expect(await detail(target.caseId)).toMatchObject({
        targetState: 'VISIBLE',
        modifiedAt: '2026-10-02T01:00:00.000Z',
        isModifiedAfterReport: true,
        availableActions: ['DELETE_REVIEW', 'NO_ACTION'],
      });

      const secondId = await addReviewReport(target, reporterB, 'OTHER', kst('2026-10-03 10:00:00'));
      expect(await detail(target.caseId)).toMatchObject({
        isModifiedAfterReport: true,
        availableActions: ['DELETE_REVIEW', 'NO_ACTION'],
      });

      const historyId = await addHandled(target.caseId, 'NO_ACTION', kst('2026-10-03 11:00:00'));
      for (const id of [firstId, secondId]) {
        await fixture.update('kindergarten_app_review_report', id, {
          status: 'NO_ACTION',
          handled_history_id: historyId,
        });
      }
      await addReviewReport(target, withdrawn, 'OTHER', kst('2026-10-04 10:00:00'));
      expect(await detail(target.caseId)).toMatchObject({
        modifiedAt: '2026-10-02T01:00:00.000Z',
        isModifiedAfterReport: false,
        availableActions: ['DELETE_REVIEW', 'NO_ACTION'],
      });
    });

    test('a profile whose name or photo changed after the first pending report only allows no action', async () => {
      const { caseId, petId, firstReportId } = await addProfileCase();
      await fixture.update('pet', petId, { name: '보리보리', name_image_changed_at: kst('2026-10-02 10:00:00') });
      expect(await detail(caseId)).toMatchObject({
        modifiedAt: '2026-10-02T01:00:00.000Z',
        isModifiedAfterReport: true,
        availableActions: ['NO_ACTION'],
      });
      const secondId = await addNeighborReport(caseId, 'PROFILE', reporterB, 'PROFILE_AD', {
        snapshot_pet_name: '보리보리',
        snapshot_pet_image: 'pet/a.jpg',
        created_at: kst('2026-10-03 10:00:00'),
      });
      expect((await detail(caseId)).isModifiedAfterReport).toBe(true);

      for (const id of [firstReportId, secondId]) await fixture.update('neighbor_report', id, { status: 'NO_ACTION' });
      await addNeighborReport(caseId, 'PROFILE', withdrawn, 'PROFILE_AD', {
        snapshot_pet_name: '보리보리',
        snapshot_pet_image: 'pet/a.jpg',
        created_at: kst('2026-10-04 10:00:00'),
      });
      expect(await detail(caseId)).toMatchObject({
        isModifiedAfterReport: false,
        availableActions: ['REMOVE_PHOTO', 'HIDE_PROFILE', 'NO_ACTION'],
      });
    });

    test('a bubble replaced after the report counts as modified and shows the new bubble', async () => {
      const { owner, bubbleId, caseId } = await addBubbleCase(hoursFromNow(5));
      await fixture.remove('neighbor_bubble', bubbleId);
      await fixture.insert('neighbor_bubble', {
        user_id: owner.pk,
        content: '바꾼 말풍선',
        created_at: kst('2026-10-02 10:00:00'),
        expires_at: hoursFromNow(20),
      });
      expect(await detail(caseId)).toMatchObject({
        modifiedAt: '2026-10-02T01:00:00.000Z',
        isModifiedAfterReport: true,
        availableActions: ['NO_ACTION'],
        current: { type: 'NEIGHBOR_BUBBLE', content: '바꾼 말풍선', writtenAt: '2026-10-02T01:00:00.000Z' },
      });
    });

    test('handled history and result keep why no action was taken', async () => {
      const target = await addReviewCase({ status: 'NO_ACTION' });
      const historyId = await addHandled(target.caseId, 'NO_ACTION', kst('2026-10-02 10:00:00'), {
        no_action_reason: 'MODIFIED_AFTER_REPORT',
      });
      await addReviewReport(target, reporterA, 'OTHER', kst('2026-10-01 10:00:00'), {
        status: 'NO_ACTION',
        handled_history_id: historyId,
      });
      const body = await detail(target.caseId);
      expect(body.histories).toMatchObject([{ type: 'HANDLED', noActionReason: 'MODIFIED_AFTER_REPORT' }]);
      expect(body.result).toMatchObject({ action: 'NO_ACTION', noActionReason: 'MODIFIED_AFTER_REPORT' });
    });

    test('a handled review shows the last result and no actions', async () => {
      const target = await addReviewCase({ status: 'ACTION_TAKEN' }, withdrawn);
      const historyId = await addHandled(target.caseId, 'DELETE_REVIEW', kst('2026-10-02 10:00:00'), {
        violation_reason: 'ADVERTISEMENT',
        notified_reporter_count: 3,
      });
      await addReviewReport(target, reporterA, 'ADVERTISEMENT', kst('2026-10-01 10:00:00'), {
        status: 'ACTION_TAKEN',
        handled_history_id: historyId,
      });
      const removedAt = kst('2026-10-02 10:00:00');
      await fixture.update('kindergarten_app_review', target.reviewId, {
        deleted_at: removedAt,
        removed_by_operator_at: removedAt,
      });
      expect(await detail(target.caseId)).toMatchObject({
        targetState: 'REMOVED_BY_OPERATOR',
        availableActions: [],
        pendingReportCount: 0,
        notifiableReporterCount: 0,
        result: {
          action: 'DELETE_REVIEW',
          violationReason: 'ADVERTISEMENT',
          notifiedReporterCount: 3,
          isAuthorNotified: true,
          handledAt: '2026-10-02T01:00:00.000Z',
        },
        author: null,
      });
    });

    test('a review deleted by its author only allows no action', async () => {
      const target = await addReviewCase();
      await addReviewReport(target, reporterA, 'OTHER', kst('2026-10-01 10:00:00'));
      await fixture.update('kindergarten_app_review', target.reviewId, { deleted_at: kst('2026-10-02 10:00:00') });
      expect(await detail(target.caseId)).toMatchObject({
        targetState: 'DELETED_BY_AUTHOR',
        availableActions: ['NO_ACTION'],
      });
    });

    test('profile actions follow the current photo, pet and exposure', async () => {
      const { caseId, petId, exposureId } = await addProfileCase();
      await addNeighborReport(caseId, 'PROFILE', reporterA, 'PROFILE_OTHER', { snapshot_pet_image: 'pet/a.jpg' });
      await addNeighborReport(caseId, 'PROFILE', reporterB, 'PROFILE_AD', { snapshot_pet_image: 'pet/a.jpg' });
      await addNeighborReport(caseId, 'PROFILE', withdrawn, 'PROFILE_AD', { snapshot_pet_image: 'pet/a.jpg' });
      expect(await detail(caseId)).toMatchObject({
        targetState: 'HIDDEN_FROM_REPORTERS',
        hiddenReporterCount: 2,
        notifiableReporterCount: 2,
        pendingReportCount: 4,
        snapshot: { petBreed: '푸들', petGender: 'MALE', petImageUrl: `${IMAGE_BASE}/pet/a.jpg` },
        availableActions: ['REMOVE_PHOTO', 'HIDE_PROFILE', 'NO_ACTION'],
      });
      for (const photo of ['pet/b.jpg', '']) {
        await fixture.update('pet', petId, { profile_image: photo, name_image_changed_at: kst('2026-10-02 10:00:00') });
        expect(await detail(caseId)).toMatchObject({ isModifiedAfterReport: true, availableActions: ['NO_ACTION'] });
      }
      await fixture.update('neighbor_exposure', exposureId, { enabled: 0 });
      expect(await detail(caseId)).toMatchObject({
        targetState: 'EXPOSURE_OFF',
        hiddenReporterCount: 0,
        availableActions: ['NO_ACTION'],
      });
      await fixture.update('neighbor_exposure', exposureId, { hidden_by_operator_at: kst('2026-10-02 10:00:00') });
      expect((await detail(caseId)).targetState).toBe('REMOVED_BY_OPERATOR');
      await fixture.update('neighbor_exposure', exposureId, { enabled: 1, hidden_by_operator_at: null });
      await fixture.update('pet', petId, { removed_at: kst('2026-10-02 10:00:00') });
      expect(await detail(caseId)).toMatchObject({
        targetState: 'DELETED_BY_AUTHOR',
        availableActions: ['NO_ACTION'],
      });
    });

    test('bubble state distinguishes live, expired, deleted and removed', async () => {
      const live = await addBubbleCase(hoursFromNow(5));
      expect(await detail(live.caseId)).toMatchObject({
        targetState: 'VISIBLE',
        availableActions: ['DELETE_BUBBLE', 'NO_ACTION'],
        snapshot: {
          type: 'NEIGHBOR_BUBBLE',
          petAge: null,
          petImageUrl: null,
          expiresAt: hoursFromNow(5).toISOString(),
        },
      });
      await fixture.update('neighbor_exposure', live.exposureId, { enabled: 0 });
      expect(await detail(live.caseId)).toMatchObject({ targetState: 'EXPOSURE_OFF', availableActions: ['NO_ACTION'] });

      const expired = await addBubbleCase(hoursFromNow(-1));
      expect(await detail(expired.caseId)).toMatchObject({ targetState: 'EXPIRED', availableActions: ['NO_ACTION'] });

      const migrated = await addBubbleCase(null, false);
      expect(await detail(migrated.caseId)).toMatchObject({
        targetState: 'EXPIRED',
        snapshot: { writtenAt: null, expiresAt: null },
      });

      const deleted = await addBubbleCase(hoursFromNow(5), false);
      expect(await detail(deleted.caseId)).toMatchObject({
        targetState: 'DELETED_BY_AUTHOR',
        availableActions: ['NO_ACTION'],
      });
      await addHandled(deleted.caseId, 'DELETE_BUBBLE', new Date(), { violation_reason: 'BUBBLE_ABUSIVE' });
      expect((await detail(deleted.caseId)).targetState).toBe('REMOVED_BY_OPERATOR');
    });
  });

  describe('handling', () => {
    const post = (id: number, body: unknown) => call('post', `/reports/${id}/actions`, '/reports/{id}/actions', body);
    const logsOf = (id: number) =>
      database.db
        .select()
        .from(changeLogs)
        .where(
          and(eq(changeLogs.targetType, 'REPORT'), eq(changeLogs.targetId, id), like(changeLogs.actorEmail, `${RUN}%`))
        );
    const newTarget = async () => {
      const target = await addReviewCase();
      const reportId = await addReviewReport(target, reporterA, 'ADVERTISEMENT', kst('2026-10-01 10:00:00'));
      return { ...target, reportId };
    };
    const applyInJava = (target: Awaited<ReturnType<typeof newTarget>>) => {
      javaReply = async () => {
        const now = new Date();
        const historyId = await addHandled(target.caseId, 'DELETE_REVIEW', now, { violation_reason: 'ADVERTISEMENT' });
        await fixture.update('report_case', target.caseId, { status: 'ACTION_TAKEN' });
        await fixture.update('kindergarten_app_review_report', target.reportId, {
          status: 'ACTION_TAKEN',
          handled_history_id: historyId,
        });
        await fixture.update('kindergarten_app_review', target.reviewId, {
          deleted_at: now,
          removed_by_operator_at: now,
        });
        return { status: 200, body: { data: { id: target.caseId } } };
      };
    };
    const deletion = { action: 'DELETE_REVIEW', violationReason: 'ADVERTISEMENT', memo: '   ' };

    test('calls Java as the signed-in member, records the change and returns the latest detail', async () => {
      const target = await newTarget();
      applyInJava(target);
      const response = await post(target.caseId, deletion);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        status: 'ACTION_TAKEN',
        targetState: 'REMOVED_BY_OPERATOR',
        result: { action: 'DELETE_REVIEW' },
      });
      expect(javaCalls).toEqual([
        {
          method: 'POST',
          url: `/api/v0/platform-admin/reports/${target.caseId}/actions`,
          key: 'report-key',
          body: {
            memberId: memberIds.operator,
            action: 'DELETE_REVIEW',
            violationReason: 'ADVERTISEMENT',
            memo: null,
          },
        },
      ]);
      expect(await logsOf(target.caseId)).toMatchObject([
        {
          action: 'REPORT_REVIEW_DELETED',
          targetLabel: `신고 #${target.caseId}`,
          actorMemberId: memberIds.operator,
          beforeValue: null,
          afterValue: null,
        },
      ]);
    });

    test.each([
      ['REPORT-404-1', 404, 'REPORT_NOT_FOUND'],
      ['REPORT-400-1', 400, 'VALIDATION_FAILED'],
      ['REPORT-409-1', 409, 'REPORT_ALREADY_HANDLED'],
      ['REPORT-409-2', 409, 'REPORT_ACTION_UNAVAILABLE'],
    ])('maps Java %s and records nothing', async (javaCode, status, code) => {
      const target = await newTarget();
      javaReply = async () => ({ status, body: { code: javaCode } });
      const response = await post(target.caseId, deletion);
      expect(response.status).toBe(status);
      expect((await response.json()).code).toBe(code);
      expect(await logsOf(target.caseId)).toHaveLength(0);
    });

    test('a Java server error becomes a common 500 and records nothing', async () => {
      const target = await newTarget();
      const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      try {
        const response = await fetch(`${baseUrl}/api/v0/admin/reports/${target.caseId}/actions`, {
          method: 'POST',
          headers: { origin: ORIGIN, cookie: cookies.operator, 'content-type': 'application/json' },
          body: JSON.stringify(deletion),
        });
        expect(response.status).toBe(500);
        expect((await response.json()).code).toBe('INTERNAL_ERROR');
      } finally {
        error.mockRestore();
      }
      expect(javaCalls).toHaveLength(1);
      expect(await logsOf(target.caseId)).toHaveLength(0);
      expect((await detail(target.caseId)).status).toBe('RECEIVED');
    });

    test('rejects invalid input before calling Java', async () => {
      const target = await newTarget();
      for (const body of [
        { action: 'DELETE_REVIEW', violationReason: null, memo: null },
        { action: 'NO_ACTION', violationReason: 'OTHER', memo: null },
        { action: 'BAN', violationReason: 'OTHER', memo: null },
        { action: 'DELETE_REVIEW', violationReason: 'UNKNOWN', memo: null },
        { action: 'NO_ACTION', violationReason: null, memo: '가'.repeat(501) },
        { action: 'NO_ACTION' },
      ])
        expect((await post(target.caseId, body)).status, JSON.stringify(body).slice(0, 80)).toBe(400);
      expect(javaCalls).toHaveLength(0);
      javaReply = async () => ({ status: 200, body: {} });
      const longest = { action: 'NO_ACTION', violationReason: null, memo: '가'.repeat(500) };
      expect((await post(target.caseId, longest)).status).toBe(200);
      expect(javaCalls[0]!.body).toMatchObject({ memo: longest.memo });
    });

    test('still succeeds when the change log cannot be written', async () => {
      const target = await newTarget();
      applyInJava(target);
      const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const transaction = vi.spyOn(database.db, 'transaction').mockRejectedValue(new Error('change log unavailable'));
      try {
        expect((await post(target.caseId, deletion)).status).toBe(200);
        expect(error).toHaveBeenCalledWith(expect.stringContaining('변경 이력 수동 보완 필요'), expect.anything());
      } finally {
        transaction.mockRestore();
        error.mockRestore();
      }
      expect(await logsOf(target.caseId)).toHaveLength(0);
      expect(javaCalls).toHaveLength(1);
    });
  });
});
