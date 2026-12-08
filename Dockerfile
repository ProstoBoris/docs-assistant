# syntax=docker/dockerfile:1
# One image runs the whole site: the NestJS API also serves the built React app.

# ---- Shared base: Node plus the pnpm version pinned in package.json ----
FROM node:24-alpine AS base
ENV CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo

# ---- Build both apps ----
FROM base AS build
# Package manifests first: Docker reuses this install layer until they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile
COPY apps ./apps
RUN pnpm --filter web build && pnpm --filter api build

# ---- Only what the API needs at runtime: no dev tools, no web dependencies ----
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --prod --frozen-lockfile --filter api

# ---- Runtime image ----
FROM node:24-alpine
ENV NODE_ENV=production PORT=3000 WEB_DIST_PATH=/app/apps/web/dist
WORKDIR /app
COPY --from=prod-deps /repo/node_modules ./node_modules
COPY --from=prod-deps /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /repo/apps/api/package.json ./apps/api/
COPY --from=build /repo/apps/api/dist ./apps/api/dist
COPY --from=build /repo/apps/web/dist ./apps/web/dist

WORKDIR /app/apps/api
# Run as the unprivileged user that the Node image provides, not as root.
USER node
EXPOSE 3000
# Bring the database schema up to date, then start the API.
CMD ["sh", "-c", "node dist/database/migrate.js && exec node dist/main.js"]
