import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import type { Env } from './config/env.schema.js';

/**
 * App-wide settings, shared by main.ts and the end-to-end tests
 * so that tests exercise the app exactly as it runs in production.
 */
export function configureApp(app: INestApplication): void {
  // Every route lives under /api, e.g. GET /api/health.
  app.setGlobalPrefix('api');

  // Behind a proxy, request.ip is the visitor's address taken from
  // X-Forwarded-For, which the demo's per-visitor limit relies on. Only
  // the given number of proxies are trusted, so a client can't fake it.
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  (app as NestExpressApplication).set(
    'trust proxy',
    config.get('TRUST_PROXY_HOPS', { infer: true }),
  );

  // Makes cookies available as request.cookies (used for refresh tokens).
  app.use(cookieParser());

  // Validate request bodies, query strings and params against their DTO
  // classes: unknown fields are rejected, and values are converted to the
  // declared types.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Send every error in the same JSON shape.
  app.useGlobalFilters(new AllExceptionsFilter());

  // Close the database connection cleanly when the process is stopped.
  app.enableShutdownHooks();
}
