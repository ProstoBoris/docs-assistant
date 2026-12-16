import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { EMBEDDINGS } from '../src/embeddings/embeddings.js';
import { IndexingService } from '../src/indexing/indexing.service.js';
import { IndexingWorker } from '../src/indexing/indexing.worker.js';
import { ANSWER_MODEL } from '../src/questions/answer-model.js';
import type { AnswerResponse } from '../src/questions/answer.response.js';
import { QUOTA_EXCEEDED } from '../src/questions/question-quota.js';
import { NO_DOCUMENTS_ANSWER } from '../src/questions/questions.service.js';
import type { QuotaResponse } from '../src/questions/quota.response.js';
import { resetDatabase } from './database.js';
import { FakeAnswerModel } from './fake-answer-model.js';
import { FakeEmbeddings } from './fake-embeddings.js';

describe('Questions (e2e)', () => {
  let app: INestApplication<App>;
  let indexing: IndexingService;
  let embeddings: FakeEmbeddings;
  let model: FakeAnswerModel;

  beforeAll(async () => {
    embeddings = new FakeEmbeddings();
    model = new FakeAnswerModel();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EMBEDDINGS)
      .useValue(embeddings)
      .overrideProvider(ANSWER_MODEL)
      .useValue(model)
      // Documents are indexed by calling IndexingService directly.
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
    model.reply = () => 'From the documents [1].';
    model.quote = () => [];
    model.failWith = null;
    model.questions = [];
    model.lastSources = [];
  });

  afterAll(async () => {
    await app.close();
  });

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

  async function addDocument(
    auth: string,
    content: string,
    filename: string,
  ): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/documents')
      .set('Authorization', auth)
      .attach('file', Buffer.from(content), filename)
      .expect(201);
    const id = (response.body as { id: string }).id;
    await indexing.index(id);
    return id;
  }

  function ask(auth: string, question: unknown) {
    return request(app.getHttpServer())
      .post('/api/questions')
      .set('Authorization', auth)
      .send({ question });
  }

  it('answers from the closest passages and returns the cited ones', async () => {
    const auth = await signUp('ada@example.com');
    const leaveId = await addDocument(
      auth,
      'Employees get twenty five days of paid leave every year.',
      'leave.md',
    );
    await addDocument(auth, 'The office kitchen closes at six.', 'kitchen.txt');
    model.reply = (sources) =>
      `You get 25 days [${sources.length}] of paid leave [1].`;

    const response = await ask(auth, '  How many days of paid leave?  ').expect(
      200,
    );

    expect(model.questions).toEqual(['How many days of paid leave?']);
    // Closest first: the leave passage shares the most words.
    expect(model.lastSources.map((s) => s.filename)).toEqual([
      'leave.md',
      'kitchen.txt',
    ]);
    expect(response.body).toEqual<AnswerResponse>({
      answer: 'You get 25 days [1] of paid leave [2].',
      citations: [
        {
          number: 1,
          documentId: expect.any(String) as string,
          filename: 'kitchen.txt',
          page: null,
          passage: 'The office kitchen closes at six.',
          highlight: null,
        },
        {
          number: 2,
          documentId: leaveId,
          filename: 'leave.md',
          page: null,
          passage: 'Employees get twenty five days of paid leave every year.',
          highlight: null,
        },
      ],
      quota: {
        limit: 3,
        remaining: 2,
        resetsAt: expect.any(String) as string,
      },
    });
  });

  it('highlights the quote that supports each citation', async () => {
    const auth = await signUp('ada@example.com');
    await addDocument(
      auth,
      'Leave is earned monthly. Employees get twenty five days of paid leave every year.',
      'leave.md',
    );
    await addDocument(auth, 'The office kitchen closes at six.', 'kitchen.txt');
    // Sources are shown closest first: leave.md is 1, kitchen.txt is 2.
    model.reply = () => 'Kitchen [2]. Leave [1].';
    model.quote = () => [
      // Made up, so it gets no highlight; the real one after it does.
      { source: 1, quote: 'Employees get thirty days off.' },
      { source: 1, quote: 'employees get twenty five days of paid leave' },
      { source: 2, quote: 'Not in the kitchen passage at all.' },
    ];

    const response = await ask(auth, 'How many days of paid leave?').expect(
      200,
    );

    const [kitchen, leave] = (response.body as AnswerResponse).citations;
    expect(kitchen).toMatchObject({ filename: 'kitchen.txt', highlight: null });
    expect(leave.filename).toBe('leave.md');
    expect(
      leave.passage.slice(leave.highlight!.start, leave.highlight!.end),
    ).toBe('Employees get twenty five days of paid leave');
  });

  it('returns no citations when the answer cites nothing', async () => {
    const auth = await signUp('ada@example.com');
    await addDocument(auth, 'Some notes.', 'notes.txt');
    model.reply = () => "The documents don't cover this.";

    const response = await ask(auth, 'What is the capital of France?').expect(
      200,
    );

    expect(response.body).toMatchObject({
      answer: "The documents don't cover this.",
      citations: [],
    });
  });

  it("never uses another user's documents", async () => {
    const ada = await signUp('ada@example.com');
    const bob = await signUp('bob@example.com');
    await addDocument(ada, 'Ada secret plans.', 'ada.txt');
    await addDocument(bob, 'Bob shopping list.', 'bob.txt');

    await ask(bob, 'What are the secret plans?').expect(200);

    expect(model.lastSources.map((s) => s.filename)).toEqual(['bob.txt']);
  });

  it('says so without calling the model when nothing is indexed', async () => {
    const auth = await signUp('ada@example.com');
    // Uploaded but not indexed yet.
    await request(app.getHttpServer())
      .post('/api/documents')
      .set('Authorization', auth)
      .attach('file', Buffer.from('Not ready.'), 'notes.txt')
      .expect(201);

    const response = await ask(auth, 'Anything?').expect(200);

    // Nothing was spent, so the question doesn't count.
    expect(response.body).toEqual({
      answer: NO_DOCUMENTS_ANSWER,
      citations: [],
      quota: { limit: 3, remaining: 3, resetsAt: null },
    });
    expect(model.questions).toEqual([]);
  });

  it('gives at most six passages to the model', async () => {
    const auth = await signUp('ada@example.com');
    const paragraphs = Array.from(
      { length: 8 },
      (_, i) => `Paragraph ${i} about leave. ${'word '.repeat(400)}`,
    );
    await addDocument(auth, paragraphs.join('\n\n'), 'long.md');

    await ask(auth, 'leave').expect(200);

    expect(model.lastSources).toHaveLength(6);
    expect(model.lastSources.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('answers 503 when OpenAI is unavailable', async () => {
    const auth = await signUp('ada@example.com');
    await addDocument(auth, 'Some notes.', 'notes.txt');
    model.failWith = new Error('429 Rate limit reached');

    const response = await ask(auth, 'Anything?').expect(503);

    expect((response.body as { message: string }).message).toBe(
      'Questions cannot be answered right now. Try again in a minute.',
    );
  });

  it('allows QUESTIONS_PER_DAY questions, then answers 429', async () => {
    const auth = await signUp('ada@example.com');
    await addDocument(auth, 'Some notes.', 'notes.txt');

    const first = await ask(auth, 'One?').expect(200);
    await ask(auth, 'Two?').expect(200);
    const third = await ask(auth, 'Three?').expect(200);
    const refused = await ask(auth, 'Four?').expect(429);

    const resetsAt = (first.body as AnswerResponse).quota.resetsAt;
    expect((third.body as AnswerResponse).quota).toEqual({
      limit: 3,
      remaining: 0,
      resetsAt,
    });
    expect(refused.body).toMatchObject({
      statusCode: 429,
      message: QUOTA_EXCEEDED,
      resetsAt,
    });
    // About a day after the first question.
    const hoursAway = (Date.parse(resetsAt!) - Date.now()) / 3_600_000;
    expect(hoursAway).toBeGreaterThan(23.9);
    expect(hoursAway).toBeLessThanOrEqual(24);
    expect(model.questions).toEqual(['One?', 'Two?', 'Three?']);
  });

  it('counts each user separately', async () => {
    const ada = await signUp('ada@example.com');
    const bob = await signUp('bob@example.com');
    await addDocument(ada, 'Ada notes.', 'ada.txt');
    await addDocument(bob, 'Bob notes.', 'bob.txt');
    for (const question of ['One?', 'Two?', 'Three?']) {
      await ask(ada, question).expect(200);
    }

    await ask(bob, 'Mine?').expect(200);
    await ask(ada, 'Four?').expect(429);
  });

  it('frees a question up 24 hours after it was asked', async () => {
    const auth = await signUp('ada@example.com');
    await addDocument(auth, 'Some notes.', 'notes.txt');
    for (const question of ['One?', 'Two?', 'Three?']) {
      await ask(auth, question).expect(200);
    }
    // Make the first question a day old.
    await app.get(DataSource).query(
      `UPDATE question_log SET asked_at = now() - interval '24 hours'
         WHERE asked_at = (SELECT min(asked_at) FROM question_log)`,
    );

    const response = await ask(auth, 'Four?').expect(200);

    expect((response.body as AnswerResponse).quota.remaining).toBe(0);
    expect(
      await app.get(DataSource).query('SELECT id FROM question_log'),
    ).toHaveLength(3);
  });

  it('never lets questions sent at once go over the limit', async () => {
    const auth = await signUp('ada@example.com');
    await addDocument(auth, 'Some notes.', 'notes.txt');

    const statuses = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        ask(auth, `Question ${i}?`).then((response) => response.status),
      ),
    );

    expect(statuses.filter((status) => status === 200)).toHaveLength(3);
    expect(statuses.filter((status) => status === 429)).toHaveLength(3);
  });

  it("doesn't count a question OpenAI couldn't answer", async () => {
    const auth = await signUp('ada@example.com');
    await addDocument(auth, 'Some notes.', 'notes.txt');
    model.failWith = new Error('429 Rate limit reached');
    await ask(auth, 'Anything?').expect(503);

    const quota = await request(app.getHttpServer())
      .get('/api/questions/quota')
      .set('Authorization', auth)
      .expect(200);

    expect(quota.body).toEqual<QuotaResponse>({
      limit: 3,
      remaining: 3,
      resetsAt: null,
    });
  });

  it('reports the quota without using it', async () => {
    const auth = await signUp('ada@example.com');
    await addDocument(auth, 'Some notes.', 'notes.txt');
    const answered = await ask(auth, 'One?').expect(200);

    const quota = await request(app.getHttpServer())
      .get('/api/questions/quota')
      .set('Authorization', auth)
      .expect(200);

    expect(quota.body).toEqual((answered.body as AnswerResponse).quota);
    await request(app.getHttpServer()).get('/api/questions/quota').expect(401);
  });

  it('rejects an empty or overly long question', async () => {
    const auth = await signUp('ada@example.com');

    await ask(auth, '   ').expect(400);
    await ask(auth, 'x'.repeat(1001)).expect(400);
    await ask(auth, 42).expect(400);
  });

  it('requires a signed-in user', async () => {
    await request(app.getHttpServer())
      .post('/api/questions')
      .send({ question: 'Hello?' })
      .expect(401);
  });
});
