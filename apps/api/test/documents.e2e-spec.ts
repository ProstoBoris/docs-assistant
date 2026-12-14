import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { INDEXING_QUEUE } from '../src/indexing/indexing-queue.js';
import { IndexingWorker } from '../src/indexing/indexing.worker.js';
import { resetDatabase } from './database.js';

describe('Documents (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      // Indexing runs in indexing-jobs.e2e-spec.ts; here documents stay
      // "uploaded".
      .overrideProvider(IndexingWorker)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Registers a user and returns an Authorization header value. */
  async function signUp(email: string): Promise<string> {
    const password = 'a long password';
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email, displayName: 'Tester', password })
      .expect(201);
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    return `Bearer ${(response.body as { accessToken: string }).accessToken}`;
  }

  function upload(auth: string, content: string | Buffer, filename: string) {
    return request(app.getHttpServer())
      .post('/api/documents')
      .set('Authorization', auth)
      .attach('file', Buffer.from(content), filename);
  }

  it('uploads a document and lists it', async () => {
    const auth = await signUp('ada@example.com');

    const uploaded = await upload(
      auth,
      'Vacation: 25 days.',
      'Handbook č. 1.txt',
    ).expect(201);

    expect(uploaded.body).toEqual({
      id: expect.any(String),
      filename: 'Handbook č. 1.txt',
      contentType: 'text/plain',
      sizeBytes: Buffer.byteLength('Vacation: 25 days.'),
      status: 'uploaded',
      failureReason: null,
      createdAt: expect.any(String),
    });

    const list = await request(app.getHttpServer())
      .get('/api/documents')
      .set('Authorization', auth)
      .expect(200);
    expect(list.body).toEqual([uploaded.body]);
  });

  it('rejects unsupported files and fake PDFs', async () => {
    const auth = await signUp('ada@example.com');

    await upload(auth, 'MZ...', 'setup.exe').expect(400);
    const fakePdf = await upload(auth, 'not really a pdf', 'report.pdf').expect(
      400,
    );
    expect(fakePdf.body.message).toContain('Unsupported file');
  });

  it('rejects files over 10 MB', async () => {
    const auth = await signUp('ada@example.com');

    await upload(
      auth,
      Buffer.alloc(10 * 1024 * 1024 + 1, 'a'),
      'big.txt',
    ).expect(413);
  });

  it('requires a file', async () => {
    const auth = await signUp('ada@example.com');

    await request(app.getHttpServer())
      .post('/api/documents')
      .set('Authorization', auth)
      .expect(400);
  });

  it("keeps each user's documents private", async () => {
    const ada = await signUp('ada@example.com');
    const bob = await signUp('bob@example.com');
    const { body } = await upload(ada, 'Ada only', 'secret.md').expect(201);
    const id = (body as { id: string }).id;

    const bobsList = await request(app.getHttpServer())
      .get('/api/documents')
      .set('Authorization', bob)
      .expect(200);
    expect(bobsList.body).toEqual([]);

    // Another user's document looks exactly like a missing one.
    await request(app.getHttpServer())
      .delete(`/api/documents/${id}`)
      .set('Authorization', bob)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/api/documents/${id}/reindex`)
      .set('Authorization', bob)
      .expect(404);
  });

  it('queues an indexing job for each upload', async () => {
    const auth = await signUp('ada@example.com');
    const { body } = await upload(auth, 'Some notes.', 'notes.txt').expect(201);

    const jobs = await app.get(PgBoss).findJobs(INDEXING_QUEUE);
    expect(jobs.map((job) => job.data)).toEqual([
      { documentId: (body as { id: string }).id },
    ]);
  });

  it('queues no job when the upload is rejected', async () => {
    const auth = await signUp('ada@example.com');
    await upload(auth, 'MZ...', 'setup.exe').expect(400);

    expect(await app.get(PgBoss).findJobs(INDEXING_QUEUE)).toEqual([]);
  });

  it('only re-indexes documents whose indexing failed', async () => {
    const auth = await signUp('ada@example.com');
    const { body } = await upload(auth, 'Some notes.', 'notes.txt').expect(201);

    const response = await request(app.getHttpServer())
      .post(`/api/documents/${(body as { id: string }).id}/reindex`)
      .set('Authorization', auth)
      .expect(409);
    expect(response.body.message).toContain('Only a document');
  });

  it('deletes a document', async () => {
    const auth = await signUp('ada@example.com');
    const { body } = await upload(auth, 'temporary', 'notes.txt').expect(201);
    const id = (body as { id: string }).id;

    await request(app.getHttpServer())
      .delete(`/api/documents/${id}`)
      .set('Authorization', auth)
      .expect(204);
    const list = await request(app.getHttpServer())
      .get('/api/documents')
      .set('Authorization', auth)
      .expect(200);
    expect(list.body).toEqual([]);
  });

  it('requires a signed-in user', async () => {
    await request(app.getHttpServer()).get('/api/documents').expect(401);
  });
});
