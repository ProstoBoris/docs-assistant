import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { join, sep } from 'node:path';

/**
 * Serves the built React app next to the API, so that browser and API share
 * one origin: no CORS, and the refresh cookie stays first-party.
 */
export function serveWebApp(app: NestExpressApplication, distPath: string) {
  app.useStaticAssets(distPath, {
    index: false,
    setHeaders: (response, path) => {
      // Vite puts a content hash in these file names, so they never change
      // and browsers may keep them for a year.
      if (path.includes(`${sep}assets${sep}`)) {
        response.setHeader(
          'Cache-Control',
          'public, max-age=31536000, immutable',
        );
      }
    },
  });

  // Any other page address (/, /login, ...) gets index.html, and React
  // Router picks the page. API routes are left to Nest.
  const indexHtml = join(distPath, 'index.html');
  app.use((request: Request, response: Response, next: NextFunction) => {
    if (request.method !== 'GET' || request.path.startsWith('/api')) {
      next();
      return;
    }
    response.setHeader('Cache-Control', 'no-cache');
    response.sendFile(indexHtml);
  });
}
