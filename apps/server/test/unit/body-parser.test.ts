import 'reflect-metadata';
import { Body, Controller, Module, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureBodyParsers, KINDERGARTEN_IMPORT_PATH } from '../../src/body-parser.js';

class ProbeController {
  importKindergartens(body: { items: unknown[] }) {
    return { count: body.items.length };
  }

  other(body: { items: unknown[] }) {
    return { count: body.items.length };
  }
}
Controller()(ProbeController);
Body()(ProbeController.prototype, 'importKindergartens', 0);
Body()(ProbeController.prototype, 'other', 0);
Post(KINDERGARTEN_IMPORT_PATH.slice(1))(
  ProbeController.prototype,
  'importKindergartens',
  Object.getOwnPropertyDescriptor(ProbeController.prototype, 'importKindergartens')!
);
Post('other')(ProbeController.prototype, 'other', Object.getOwnPropertyDescriptor(ProbeController.prototype, 'other')!);

class ProbeModule {}
Module({ controllers: [ProbeController] })(ProbeModule);

describe('configureBodyParsers', () => {
  let app: NestExpressApplication;
  let baseUrl: string;

  beforeAll(async () => {
    app = await NestFactory.create<NestExpressApplication>(ProbeModule, { bodyParser: false, logger: false });
    configureBodyParsers(app);
    await app.listen(0, '127.0.0.1');
    baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}`;
  });

  afterAll(async () => {
    await app.close();
  });

  // 300건 수집 파일(약 118KB)이 기본 제한 100KiB를 넘는 상황을 재현한다.
  const largeBody = JSON.stringify({
    items: Array.from({ length: 300 }, (_, index) => ({ data: { id: index, name: 'x'.repeat(350) } })),
  });

  it('반영 경로는 100KiB를 넘는 본문을 받는다', async () => {
    expect(largeBody.length).toBeGreaterThan(100 * 1024);
    const response = await fetch(`${baseUrl}${KINDERGARTEN_IMPORT_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: largeBody,
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ count: 300 });
  });

  it('다른 경로는 기본 제한을 유지한다', async () => {
    const response = await fetch(`${baseUrl}/other`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: largeBody,
    });
    expect(response.status).toBe(413);
  });
});
