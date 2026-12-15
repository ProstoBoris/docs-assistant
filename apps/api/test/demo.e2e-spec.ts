import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { DEMO_READ_ONLY } from '../src/demo/demo-read-only.guard.js';
import { DEMO_EMAIL, DemoService } from '../src/demo/demo.service.js';
import { EMBEDDINGS } from '../src/embeddings/embeddings.js';
import { IndexingService } from '../src/indexing/indexing.service.js';
import { IndexingWorker } from '../src/indexing/indexing.worker.js';
import { ANSWER_MODEL } from '../src/questions/answer-model.js';
import type { AnswerResponse } from '../src/questions/answer.response.js';
import { DEMO_QUOTA_EXCEEDED } from '../src/questions/question-quota.js';
import { resetDatabase } from './database.js';
import { FakeAnswerModel } from './fake-answer-model.js';
import { FakeEmbeddings } from './fake-embeddings.js';

const SAMPLES = [
  'employee-handbook.md',
  'expense-policy.md',
  'it-security-guide.md',
];

describe('Demo account (e2e)', () => {
  let app: INestApplication<App>;
  let demo: DemoService;
  let indexing: IndexingService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EMBEDDINGS)
      .useValue(new FakeEmbeddings())
      .overrideProvider(ANSWER_MODEL)
      .useValue(new FakeAnswerModel())
      .overrideProvider(IndexingWorker)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    demo = app.get(DemoService);
    indexing = app.get(IndexingService);
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Sets the demo up and indexes its documents, as the worker would. */
  async function setUpDemo(): Promise<void> {
    await demo.setUp();
    const rows = await app
      .get(DataSource)
      .query<{ id: string }[]>('SELECT id FROM documents');
    for (const { id } of rows) {
      await indexing.index(id);
    }
  }

  /** Signs in to the demo from the given address. */
  async function visit(ip = '203.0.113.1'): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/auth/demo')
      .set('X-Forwarded-For', ip)
      .expect(200);
    return `Bearer ${(response.body as { accessToken: string }).accessToken}`;
  }

  function ask(auth: string, ip: string) {
    return request(app.getHttpServer())
      .post('/api/questions')
      .set('Authorization', auth)
      .set('X-Forwarded-For', ip)
      .send({ question: 'How many days of paid leave?' });
  }

  it('creates the demo account with the sample documents once', async () => {
    await Promise.all([demo.setUp(), demo.setUp()]);
    await demo.setUp();

    const dataSource = app.get(DataSource);
    const users = await dataSource.query<{ email: string }[]>(
      'SELECT email FROM users WHERE is_demo',
    );
    const documents = await dataSource.query<{ filename: string }[]>(
      'SELECT filename FROM documents ORDER BY filename',
    );
    expect(users).toEqual([{ email: DEMO_EMAIL }]);
    expect(documents.map((d) => d.filename)).toEqual(SAMPLES);
  });

  it('signs visitors in without a password', async () => {
    await setUpDemo();
    const auth = await visit();

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', auth)
      .expect(200);
    const documents = await request(app.getHttpServer())
      .get('/api/documents')
      .set('Authorization', auth)
      .expect(200);

    expect(me.body).toMatchObject({ displayName: 'Demo visitor', demo: true });
    expect(
      (documents.body as { filename: string; status: string }[])
        .map((d) => `${d.filename} ${d.status}`)
        .sort(),
    ).toEqual(SAMPLES.map((filename) => `${filename} ready`));
  });

  it('says so when the demo is not set up', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/demo')
      .expect(404);

    expect((response.body as { message: string }).message).toBe(
      "The demo isn't available right now",
    );
  });

  it('cannot be signed in to with a password', async () => {
    await demo.setUp();

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: DEMO_EMAIL, password: 'any password at all' })
      .expect(401);
  });

  it('is read-only', async () => {
    await setUpDemo();
    const auth = await visit();
    const [document] = (
      await request(app.getHttpServer())
        .get('/api/documents')
        .set('Authorization', auth)
    ).body as { id: string }[];

    const upload = await request(app.getHttpServer())
      .post('/api/documents')
      .set('Authorization', auth)
      .attach('file', Buffer.from('Graffiti.'), 'graffiti.txt')
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/api/documents/${document.id}`)
      .set('Authorization', auth)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/documents/${document.id}/reindex`)
      .set('Authorization', auth)
      .expect(403);

    expect((upload.body as { message: string }).message).toBe(DEMO_READ_ONLY);
    const count = await app
      .get(DataSource)
      .query<{ n: number }[]>('SELECT count(*)::int AS n FROM documents');
    expect(count).toEqual([{ n: 3 }]);
  });

  it('answers questions from the sample documents', async () => {
    await setUpDemo();
    const auth = await visit();

    const response = await ask(auth, '203.0.113.1').expect(200);

    const body = response.body as AnswerResponse;
    expect(body.citations[0].filename).toBe('employee-handbook.md');
    // The per-visitor limit, from vitest.config.e2e.ts.
    expect(body.quota).toMatchObject({ limit: 2, remaining: 1 });
  });

  it('limits each visitor, and all visitors together', async () => {
    await setUpDemo();
    const auth = await visit();
    const first = '203.0.113.1';
    const second = '203.0.113.2';
    const third = '203.0.113.3';

    await ask(auth, first).expect(200);
    await ask(auth, first).expect(200);
    const refused = await ask(auth, first).expect(429);
    // A different visitor still has questions left…
    await ask(auth, second).expect(200);
    // …until all visitors together reach the daily total of 3.
    await ask(auth, third).expect(429);
    const quota = await request(app.getHttpServer())
      .get('/api/questions/quota')
      .set('Authorization', auth)
      .set('X-Forwarded-For', third)
      .expect(200);

    expect((refused.body as { message: string }).message).toBe(
      DEMO_QUOTA_EXCEEDED,
    );
    expect(quota.body).toMatchObject({ limit: 2, remaining: 0 });
  });

  it("doesn't change regular accounts", async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: 'ada@example.com',
        displayName: 'Ada',
        password: 'a long password',
      })
      .expect(201);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'a long password' })
      .expect(200);
    const auth = `Bearer ${(login.body as { accessToken: string }).accessToken}`;

    await request(app.getHttpServer())
      .post('/api/documents')
      .set('Authorization', auth)
      .attach('file', Buffer.from('Notes.'), 'notes.txt')
      .expect(201);
    const quota = await request(app.getHttpServer())
      .get('/api/questions/quota')
      .set('Authorization', auth)
      .expect(200);

    expect(login.body).toMatchObject({ user: { demo: false } });
    expect(quota.body).toMatchObject({ limit: 3, remaining: 3 });
  });
});
