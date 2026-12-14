import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { EMBEDDINGS } from '../src/embeddings/embeddings.js';
import { IndexingService } from '../src/indexing/indexing.service.js';
import { IndexingWorker } from '../src/indexing/indexing.worker.js';
import { resetDatabase } from './database.js';
import { FakeEmbeddings } from './fake-embeddings.js';

type DocumentBody = {
  id: string;
  status: string;
  failureReason: string | null;
};

describe('Indexing (e2e)', () => {
  let app: INestApplication<App>;
  let indexing: IndexingService;
  let embeddings: FakeEmbeddings;
  let auth: string;

  beforeAll(async () => {
    embeddings = new FakeEmbeddings();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EMBEDDINGS)
      .useValue(embeddings)
      // These tests call IndexingService directly, so no worker should
      // pick up the jobs that uploads create.
      .overrideProvider(IndexingWorker)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    indexing = app.get(IndexingService);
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

  async function getDocument(id: string): Promise<DocumentBody | undefined> {
    const response = await request(app.getHttpServer())
      .get('/api/documents')
      .set('Authorization', auth)
      .expect(200);
    return (response.body as DocumentBody[]).find((d) => d.id === id);
  }

  function chunksOf(id: string) {
    return app.get(DataSource).query<
      {
        chunk_index: number;
        page: number | null;
        content: string;
        dims: number;
      }[]
    >(
      `SELECT chunk_index, page, content, vector_dims(embedding) AS dims
       FROM document_chunks WHERE document_id = $1 ORDER BY chunk_index`,
      [id],
    );
  }

  it('indexes a PDF into chunks with page numbers and embeddings', async () => {
    const id = await upload(
      await readFile(new URL('./fixtures/handbook.pdf', import.meta.url)),
      'handbook.pdf',
    );
    expect((await getDocument(id))?.status).toBe('uploaded');

    await indexing.index(id);

    expect(await getDocument(id)).toMatchObject({
      status: 'ready',
      failureReason: null,
    });
    const chunks = await chunksOf(id);
    expect(chunks.map((c) => [c.chunk_index, c.page])).toEqual([
      [0, 1],
      [1, 2],
    ]);
    expect(chunks[0].content).toContain('25 days of paid leave');
    expect(chunks.every((c) => c.dims === 1536)).toBe(true);
  });

  it('replaces the old chunks when a document is indexed again', async () => {
    const id = await upload(Buffer.from('First.\n\nSecond.'), 'notes.md');

    await indexing.index(id);
    await indexing.index(id);

    expect(await chunksOf(id)).toHaveLength(1);
    expect(embeddings.calls).toBe(2);
  });

  it('marks a scanned PDF as failed, with the reason', async () => {
    const id = await upload(
      await readFile(new URL('./fixtures/scanned.pdf', import.meta.url)),
      'scan.pdf',
    );

    await indexing.index(id);

    expect(await getDocument(id)).toMatchObject({
      status: 'failed',
      failureReason:
        'This PDF has no selectable text. It may be a scanned image.',
    });
    expect(embeddings.calls).toBe(0);
  });

  it('marks a document as failed when embedding fails, without details', async () => {
    const id = await upload(Buffer.from('Some notes.'), 'notes.txt');
    embeddings.failWith = new Error('connect ECONNREFUSED api.openai.com');

    await indexing.index(id);

    expect(await getDocument(id)).toMatchObject({
      status: 'failed',
      failureReason:
        'Indexing failed because of a server problem. Try again later.',
    });
    expect(await chunksOf(id)).toHaveLength(0);
  });

  it('rethrows a server problem before the last attempt, so it can be retried', async () => {
    const id = await upload(Buffer.from('Some notes.'), 'notes.txt');
    embeddings.failWith = new Error('outage');

    await expect(indexing.index(id, { lastAttempt: false })).rejects.toThrow(
      'outage',
    );

    expect(await getDocument(id)).toMatchObject({
      status: 'processing',
      failureReason: null,
    });
  });

  it('fails an unreadable file at once, even before the last attempt', async () => {
    const id = await upload(
      await readFile(new URL('./fixtures/scanned.pdf', import.meta.url)),
      'scan.pdf',
    );

    await indexing.index(id, { lastAttempt: false });

    expect((await getDocument(id))?.status).toBe('failed');
  });

  it('can index a failed document again once the problem is gone', async () => {
    const id = await upload(Buffer.from('Some notes.'), 'notes.txt');
    embeddings.failWith = new Error('outage');
    await indexing.index(id);

    embeddings.failWith = null;
    await indexing.index(id);

    expect(await getDocument(id)).toMatchObject({
      status: 'ready',
      failureReason: null,
    });
  });

  it('deletes the chunks along with their document', async () => {
    const id = await upload(Buffer.from('Some notes.'), 'notes.txt');
    await indexing.index(id);

    await request(app.getHttpServer())
      .delete(`/api/documents/${id}`)
      .set('Authorization', auth)
      .expect(204);

    expect(await chunksOf(id)).toHaveLength(0);
  });

  it('does nothing for a document that no longer exists', async () => {
    await expect(
      indexing.index('00000000-0000-4000-8000-000000000000'),
    ).resolves.toBeUndefined();
  });
});
