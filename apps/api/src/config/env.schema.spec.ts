import { validateEnv } from './env.schema.js';

const DATABASE_URL = 'postgres://docs:docs@localhost:5432/docs_assistant';
const JWT_ACCESS_SECRET = 'a'.repeat(32);
const required = {
  DATABASE_URL,
  JWT_ACCESS_SECRET,
  AZURE_STORAGE_CONNECTION_STRING: 'UseDevelopmentStorage=true',
};

describe('validateEnv', () => {
  it('applies defaults for optional variables', () => {
    const env = validateEnv(required);

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3000);
    expect(env.JWT_ACCESS_TTL_SECONDS).toBe(900);
    expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(14);
    expect(env.AZURE_STORAGE_CONTAINER).toBe('documents');
    expect(env.OPENAI_ANSWER_MODEL).toBe('gpt-6-luna');
    expect(env.QUESTIONS_PER_DAY).toBe(20);
    expect(env.DEMO_ENABLED).toBe(false);
    expect(env.DEMO_QUESTIONS_PER_IP).toBe(10);
    expect(env.DEMO_QUESTIONS_PER_DAY).toBe(200);
    expect(env.TRUST_PROXY_HOPS).toBe(0);
  });

  it('converts PORT from a string to a number', () => {
    expect(validateEnv({ ...required, PORT: '4000' }).PORT).toBe(4000);
  });

  it('rejects a QUESTIONS_PER_DAY that is not a positive whole number', () => {
    expect(() => validateEnv({ ...required, QUESTIONS_PER_DAY: '0' })).toThrow(
      /QUESTIONS_PER_DAY/,
    );
    expect(() =>
      validateEnv({ ...required, QUESTIONS_PER_DAY: 'many' }),
    ).toThrow(/QUESTIONS_PER_DAY/);
  });

  it('reads DEMO_ENABLED as a boolean', () => {
    expect(
      validateEnv({ ...required, DEMO_ENABLED: 'true' }).DEMO_ENABLED,
    ).toBe(true);
    expect(
      validateEnv({ ...required, DEMO_ENABLED: 'false' }).DEMO_ENABLED,
    ).toBe(false);
    expect(() => validateEnv({ ...required, DEMO_ENABLED: 'maybe' })).toThrow(
      /DEMO_ENABLED/,
    );
  });

  it('rejects a missing DATABASE_URL', () => {
    expect(() => validateEnv({ JWT_ACCESS_SECRET })).toThrow(/DATABASE_URL/);
  });

  it('rejects a DATABASE_URL that is not a Postgres URL', () => {
    expect(() =>
      validateEnv({ ...required, DATABASE_URL: 'mysql://localhost:3306/db' }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validateEnv({ ...required, NODE_ENV: 'staging' })).toThrow(
      /NODE_ENV/,
    );
  });

  it('rejects a JWT secret shorter than 32 characters', () => {
    expect(() =>
      validateEnv({ ...required, JWT_ACCESS_SECRET: 'too-short' }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('requires OPENAI_API_KEY in production only', () => {
    expect(validateEnv(required).OPENAI_API_KEY).toBeUndefined();
    expect(() => validateEnv({ ...required, NODE_ENV: 'production' })).toThrow(
      /OPENAI_API_KEY is required in production/,
    );
    expect(
      validateEnv({ ...required, NODE_ENV: 'production', OPENAI_API_KEY: 'k' })
        .OPENAI_API_KEY,
    ).toBe('k');
  });
});
