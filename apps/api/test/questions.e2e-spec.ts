import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { EMBEDDINGS } from '../src/embeddings/embeddings.js';
import { IndexingService } from '../src/indexing/indexing.service.js';
import { IndexingWorker } from '../src/indexing/indexing.worker.js';
import { ANSWER_MODEL } from '../src/questions/answer-model.js';
import type { AnswerResponse } from '../src/questions/answer.response.js';
import { NO_DOCUMENTS_ANSWER } from '../src/questions/questions.service.js';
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
        },
        {
          number: 2,
          documentId: leaveId,
          filename: 'leave.md',
          page: null,
          passage: 'Employees get twenty five days of paid leave every year.',
        },
      ],
    });
  });

  it('returns no citations when the answer cites nothing', async () => {
    const auth = await signUp('ada@example.com');
    await addDocument(auth, 'Some notes.', 'notes.txt');
    model.reply = () => "The documents don't cover this.";

    const response = await ask(auth, 'What is the capital of France?').expect(
      200,
    );

    expect(response.body).toEqual({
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

    expect(response.body).toEqual({
      answer: NO_DOCUMENTS_ANSWER,
      citations: [],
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
