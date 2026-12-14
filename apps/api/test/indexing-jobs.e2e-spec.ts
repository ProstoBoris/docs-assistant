import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { PgBoss } from 'pg-boss';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { EMBEDDINGS } from '../src/embeddings/embeddings.js';
import {
  INDEXING_DEAD_LETTER_QUEUE,
  INDEXING_QUEUE_OPTIONS,
  type IndexingQueueOptions,
} from '../src/indexing/indexing-queue.js';
import { resetDatabase } from './database.js';
import { FakeEmbeddings } from './fake-embeddings.js';

type DocumentBody = {
  id: string;
  status: string;
  failureReason: string | null;
};

// Retries without waiting, so the tests stay fast.
const queueOptions: IndexingQueueOptions = {
  retryLimit: 2,
  retryDelay: 0,
  retryBackoff: false,
  expireInSeconds: 60,
  notify: true,
};

// A worker looks for retried jobs every 2 seconds, so a test with
// retries takes a few seconds.
describe('Indexing jobs (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let embeddings: FakeEmbeddings;
  let auth: string;

  beforeAll(async () => {
    embeddings = new FakeEmbeddings();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EMBEDDINGS)
      .useValue(embeddings)
      .overrideProvider(INDEXING_QUEUE_OPTIONS)
      .useValue(queueOptions)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    embeddings.failWith = null;
    embeddings.failTimes = Infinity;
    embeddings.calls = 0;

    const credentials = {
      email: 'ada@example.com',
      password: 'a long password',
    };
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...credentials, displayName: 'Ada' })
      .expect(201);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(credentials)
      .expect(200);
    auth = `Bearer ${(login.body as { accessToken: string }).accessToken}`;
  });

  afterAll(async () => {
    await app.close();
  });

  async function upload(data: Buffer, filename: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/documents')
      .set('Authorization', auth)
      .attach('file', data, filename)
      .expect(201);
    return (response.body as DocumentBody).id;
  }

  /** Polls the documents list, like the web app does, until indexing ends. */
  async function waitUntilIndexed(id: string): Promise<DocumentBody> {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const response = await request(app.getHttpServer())
        .get('/api/documents')
        .set('Authorization', auth)
        .expect(200);
      const document = (response.body as DocumentBody[]).find(
        (d) => d.id === id,
      );
      if (document?.status === 'ready' || document?.status === 'failed') {
        return document;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Document ${id} was not indexed in time`);
  }

  it('indexes an uploaded document in the background', async () => {
    const id = await upload(
      await readFile(new URL('./fixtures/handbook.pdf', import.meta.url)),
      'handbook.pdf',
    );

    expect(await waitUntilIndexed(id)).toMatchObject({
      status: 'ready',
      failureReason: null,
    });
    expect(embeddings.calls).toBe(1);
  });

  it('retries after a temporary outage', async () => {
    embeddings.failWith = new Error('outage');
    embeddings.failTimes = 1;

    const id = await upload(Buffer.from('Some notes.'), 'notes.txt');

    expect((await waitUntilIndexed(id)).status).toBe('ready');
    expect(embeddings.calls).toBe(2);
  });

  it('marks the document as failed once every attempt has failed', async () => {
    embeddings.failWith = new Error('outage');

    const id = await upload(Buffer.from('Some notes.'), 'notes.txt');

    expect(await waitUntilIndexed(id)).toMatchObject({
      status: 'failed',
      failureReason:
        'Indexing failed because of a server problem. Try again later.',
    });
    // The first attempt plus two retries.
    expect(embeddings.calls).toBe(3);
  });

  it('does not retry a file that cannot be read', async () => {
    const id = await upload(
      await readFile(new URL('./fixtures/scanned.pdf', import.meta.url)),
      'scan.pdf',
    );

    expect((await waitUntilIndexed(id)).status).toBe('failed');
    expect(embeddings.calls).toBe(0);
  });

  it('indexes a failed document again on request', async () => {
    embeddings.failWith = new Error('outage');
    const id = await upload(Buffer.from('Some notes.'), 'notes.txt');
    expect((await waitUntilIndexed(id)).status).toBe('failed');

    embeddings.failWith = null;
    const response = await request(app.getHttpServer())
      .post(`/api/documents/${id}/reindex`)
      .set('Authorization', auth)
      .expect(202);

    expect(response.body).toMatchObject({
      id,
      status: 'uploaded',
      failureReason: null,
    });
    expect((await waitUntilIndexed(id)).status).toBe('ready');
  });

  it('fails a document whose job was given up on without an answer', async () => {
    const stuck = await upload(Buffer.from('Some notes.'), 'stuck.txt');
    const indexed = await upload(Buffer.from('Other notes.'), 'indexed.txt');
    await waitUntilIndexed(stuck);
    await waitUntilIndexed(indexed);
    // As if the container had stopped during the last attempt.
    await app
      .get(DataSource)
      .query(`UPDATE documents SET status = 'processing' WHERE id = $1`, [
        stuck,
      ]);

    // What pg-boss does when the last attempt times out.
    const boss = app.get(PgBoss);
    await boss.send(INDEXING_DEAD_LETTER_QUEUE, { documentId: stuck });
    await boss.send(INDEXING_DEAD_LETTER_QUEUE, { documentId: indexed });

    expect(await waitUntilIndexed(stuck)).toMatchObject({
      status: 'failed',
      failureReason:
        'Indexing failed because of a server problem. Try again later.',
    });
    // Give the second job time to run, then check it changed nothing.
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    expect((await waitUntilIndexed(indexed)).status).toBe('ready');
  });
});
