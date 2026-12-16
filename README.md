# Docs Assistant

Upload documents and ask questions about them. Every answer cites the exact passages it is based on, so you can check it in one click.

A full-stack RAG (retrieval-augmented generation) app built with React, NestJS, PostgreSQL with pgvector, and Azure.

**Try it:** https://docs-assistant.lemoncoast-02c1c89f.polandcentral.azurecontainerapps.io (use the "Try the demo" button, no sign-up needed)

![Asking a question in the demo: the answer cites the employee handbook, and the cited passage is open below it](docs/screenshots/ask.png)

## Features

- **Cited answers.** Each answer marks its sources as [1], [2] and so on. Clicking a marker or a source name opens the passage the answer is based on, with its file name and, for PDFs, its page. If the documents don't cover a question, the assistant says so and doesn't guess.
- **PDF, TXT and Markdown uploads** up to 10 MB, with drag and drop.
- **Background indexing.** Text is extracted, split into chunks and embedded in a job queue. The documents page shows progress, failure reasons and a Retry button.
- **Accounts** with short-lived access tokens and rotating refresh tokens in httpOnly cookies. A reused refresh token ends the whole session family.
- **Per-user daily question quota**, so one account can't run up the OpenAI bill. Questions that fail or need no model call aren't counted.
- **Demo account** that visitors can use without signing up. It is read-only and has its own per-visitor and total limits.

![The demo's sample documents, all indexed and ready](docs/screenshots/documents.png)

## How it works

```mermaid
flowchart LR
  Browser["React app"] -->|"/api"| API["NestJS API"]
  API --> Blob[("Azure Blob Storage<br/>original files")]
  API --> DB[("PostgreSQL + pgvector<br/>users, documents, chunks")]
  API -->|enqueue| Queue["pg-boss queue<br/>(in PostgreSQL)"]
  Queue --> Worker["Indexing worker"]
  Worker --> Blob
  Worker -->|embeddings| OpenAI["OpenAI API"]
  Worker --> DB
  API -->|"embed question, write answer"| OpenAI
```

**Indexing.** An upload is stored in Blob Storage and a job is queued in the same database transaction as the document row. The worker extracts the text page by page (unpdf for PDFs), splits it into chunks of about 2,000 characters with a 200-character overlap that never cross a page, embeds them with `text-embedding-3-small` (1,536 dimensions), and saves them. Temporary errors are retried. Only the last failed attempt marks the document as failed, with a reason the user can act on.

**Answering.** The question is embedded and the 6 nearest chunks of the user's own ready documents are found with an HNSW index on cosine distance. The model gets them as numbered passages and must cite them. The passages are marked as data, so instructions hidden in a document can't change its rules. The server then renumbers the citations in order of use and returns only the passages the answer cited.

**Limits.** Each question is logged. An account gets `QUESTIONS_PER_DAY` questions in any 24 hours, checked under a per-user advisory lock so parallel requests can't exceed it. Over the limit, the API answers 429 with the time the next question frees up.

## Tech stack

| Area | Tools |
| --- | --- |
| Web | React 19, TypeScript, Vite, TanStack Query, React Router |
| API | NestJS 12 (ESM), TypeORM with explicit migrations, Zod for environment validation, pg-boss for jobs |
| Data | PostgreSQL 17 with pgvector, Azure Blob Storage (Azurite locally) |
| AI | OpenAI embeddings (`text-embedding-3-small`) and the Responses API for answers |
| Quality | Vitest unit and end-to-end tests against a real database, oxlint, Prettier |
| Delivery | Docker, GitHub Actions, GitHub Container Registry, Azure Container Apps |

## Run it locally

You need Node 24, pnpm 12 and Docker.

```bash
pnpm install
pnpm infra:up                         # Postgres (port 5433) and Azurite in Docker
cp apps/api/.env.example apps/api/.env
# Edit apps/api/.env: set JWT_ACCESS_SECRET, and OPENAI_API_KEY to index and answer
pnpm db:migrate
pnpm dev                              # API on :3000, web app on :5173
```

Open http://localhost:5173. To try the demo locally, set `DEMO_ENABLED=true` in `apps/api/.env` and restart the API. It creates the demo account and indexes its sample documents.

## Tests

```bash
pnpm lint
pnpm test        # unit tests (API and web)
pnpm test:e2e    # API end-to-end tests: needs `pnpm infra:up`
```

The end-to-end tests run against a separate `docs_assistant_test` database, which they create and migrate themselves. OpenAI is replaced by fakes, so the tests are free, fast and deterministic.

## Configuration

The API validates its environment on startup and refuses to start if anything is missing or malformed. See [`apps/api/.env.example`](apps/api/.env.example) for every variable. The main ones:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | | Signs access tokens, at least 32 characters |
| `AZURE_STORAGE_CONNECTION_STRING` | | Where uploads are stored |
| `OPENAI_API_KEY` | | Required in production |
| `OPENAI_ANSWER_MODEL` | `gpt-6-luna` | Model that writes answers |
| `QUESTIONS_PER_DAY` | `20` | Questions per account in any 24 hours |
| `DEMO_ENABLED` | `false` | Creates the demo account on startup |
| `DEMO_QUESTIONS_PER_IP` / `DEMO_QUESTIONS_PER_DAY` | `10` / `200` | Demo limits per visitor and in total |
| `TRUST_PROXY_HOPS` | `0` | Proxies in front of the app; `1` on Azure Container Apps |

## Deployment

Every push to `main` runs the [CI/CD workflow](.github/workflows/ci.yml):

1. **Verify:** lint, unit tests, build, migrations and end-to-end tests against Postgres and Azurite.
2. **Publish:** build one Docker image, in which the API also serves the built web app, and push it to GitHub Container Registry.
3. **Deploy:** roll it out to Azure Container Apps, signing in to Azure with OpenID Connect (no stored passwords), then wait until the new revision passes its health check.

The container applies pending migrations before it starts. Secrets live in Container App secrets, never in the repository.

## Project structure

```
apps/
  api/   NestJS API: auth, documents, indexing, questions, demo
  web/   React app: sign-in, documents, Ask page
docs/    Screenshots for this README
```

## License

[MIT](LICENSE)
