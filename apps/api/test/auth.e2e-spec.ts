import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { resetDatabase } from './database.js';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;

  const validUser = {
    email: 'Ada@Example.com ',
    displayName: ' Ada Lovelace ',
    password: 'analytical engine',
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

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

  describe('POST /api/auth/register', () => {
    it('creates the account and returns it without the password', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send(validUser)
        .expect(201);

      expect(response.body).toEqual({
        id: expect.any(String),
        email: 'ada@example.com',
        displayName: 'Ada Lovelace',
        createdAt: expect.any(String),
      });
    });

    it('stores a hash, never the password itself', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send(validUser)
        .expect(201);

      const [row] = await app
        .get(DataSource)
        .query<{ password_hash: string }[]>('SELECT password_hash FROM users');
      expect(row.password_hash).toMatch(/^scrypt\$/);
      expect(row.password_hash).not.toContain(validUser.password);
    });

    it('rejects an email that is already registered, in any letter case', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send(validUser)
        .expect(201);

      const response = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validUser, email: 'ADA@example.com' })
        .expect(409);

      expect(response.body.message).toBe(
        'An account with this email already exists',
      );
    });

    it('lists every validation problem', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ email: 'not-an-email', displayName: '', password: 'short' })
        .expect(400);

      expect(response.body.message).toEqual(
        expect.arrayContaining([
          'email must be an email',
          'displayName must be longer than or equal to 1 characters',
          'password must be longer than or equal to 8 characters',
        ]),
      );
    });

    it('rejects fields that are not part of the form', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validUser, isAdmin: true })
        .expect(400);

      expect(response.body.message).toContain(
        'property isAdmin should not exist',
      );
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send(validUser)
        .expect(201);
    });

    it('returns an access token and the user', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'ADA@example.com', password: validUser.password })
        .expect(200);

      expect(response.body).toEqual({
        accessToken: expect.any(String),
        tokenType: 'Bearer',
        expiresIn: 900,
        user: expect.objectContaining({ email: 'ada@example.com' }),
      });
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
      const wrongPassword = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'ada@example.com', password: 'not her password' })
        .expect(401);
      const unknownEmail = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'whatever it is' })
        .expect(401);

      expect(wrongPassword.body.message).toBe('Invalid email or password');
      expect(unknownEmail.body.message).toBe(wrongPassword.body.message);
    });
  });

  describe('GET /api/auth/me', () => {
    async function logIn(): Promise<string> {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send(validUser)
        .expect(201);
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: validUser.email, password: validUser.password })
        .expect(200);
      return (response.body as { accessToken: string }).accessToken;
    }

    it('returns the signed-in user', async () => {
      const token = await logIn();

      const response = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toMatchObject({
        email: 'ada@example.com',
        displayName: 'Ada Lovelace',
      });
    });

    it('rejects a request without a token', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/auth/me')
        .expect(401);

      expect(response.body.message).toBe('Missing access token');
    });

    it('rejects a token whose signature was tampered with', async () => {
      const token = await logIn();
      const tampered = token.slice(0, -2) + (token.endsWith('A') ? 'BB' : 'AA');

      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tampered}`)
        .expect(401);
    });

    it('rejects a valid token once the account is gone', async () => {
      const token = await logIn();
      await resetDatabase(app);

      const response = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);

      expect(response.body.message).toBe('Account no longer exists');
    });
  });
});
