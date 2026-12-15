import { z } from 'zod';

/**
 * Every environment variable the API reads, with its type and default.
 * The app refuses to start if any of them is missing or malformed.
 */
const baseSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Signs access tokens. Anyone who knows it can mint tokens for any user,
  // so it must be long, random, and different in every environment.
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  // How long someone stays signed in without logging in again.
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(14),
  // In production the API also serves the built web app from this folder,
  // so the whole site runs on one address. Unset in development, where
  // Vite serves the web app.
  WEB_DIST_PATH: z.string().optional(),
  // Where uploaded files are kept. "UseDevelopmentStorage=true" points at
  // the Azurite emulator from docker-compose.yml.
  AZURE_STORAGE_CONNECTION_STRING: z.string().min(1),
  // Azure container names: 3-63 lowercase letters, digits and hyphens.
  AZURE_STORAGE_CONTAINER: z
    .string()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/)
    .default('documents'),
  // Turns document chunks and questions into embeddings. Optional in
  // development and tests, so the app runs without one; required in
  // production (checked below).
  OPENAI_API_KEY: z.string().min(1).optional(),
  // The OpenAI model that writes answers. A small, cheap one is enough,
  // since it only has to find the answer in a few passages.
  OPENAI_ANSWER_MODEL: z.string().min(1).default('gpt-6-luna'),
  // Questions each user can ask in any 24 hours. Every question costs an
  // OpenAI call, so this caps what one account can spend.
  QUESTIONS_PER_DAY: z.coerce.number().int().positive().default(20),
  // Creates the shared, read-only demo account with sample documents when
  // the app starts, and lets visitors sign in to it without an account.
  DEMO_ENABLED: z.stringbool().default(false),
  // The demo is shared, so it has limits of its own: per visitor (by IP
  // address) and for all visitors together.
  DEMO_QUESTIONS_PER_IP: z.coerce.number().int().positive().default(10),
  DEMO_QUESTIONS_PER_DAY: z.coerce.number().int().positive().default(200),
  // How many proxies sit in front of the app and add X-Forwarded-For. 0
  // locally; 1 on Azure Container Apps, whose ingress is one proxy. Without
  // it, every visitor seems to come from the proxy's address.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
});

export const envSchema = baseSchema.refine(
  (env) => env.NODE_ENV !== 'production' || env.OPENAI_API_KEY !== undefined,
  {
    path: ['OPENAI_API_KEY'],
    message: 'OPENAI_API_KEY is required in production',
  },
);

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
