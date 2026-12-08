import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import type { Env } from './config/env.schema.js';
import { serveWebApp } from './web-app.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const webDistPath = config.get('WEB_DIST_PATH', { infer: true });
  if (webDistPath) {
    serveWebApp(app, webDistPath);
  }

  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
