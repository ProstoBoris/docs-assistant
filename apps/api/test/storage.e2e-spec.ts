import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { validateEnv } from '../src/config/env.schema.js';
import { FILE_STORAGE, type FileStorage } from '../src/storage/file-storage.js';
import { StorageModule } from '../src/storage/storage.module.js';

// Runs against the Azurite emulator, the same way the app uses Azure.
describe('FileStorage (e2e)', () => {
  let app: INestApplication;
  let storage: FileStorage;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        StorageModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    storage = app.get<FileStorage>(FILE_STORAGE);
  });

  afterAll(async () => {
    await app.close();
  });

  it('stores, returns, and deletes a file', async () => {
    const key = `tests/${randomUUID()}.txt`;

    await storage.upload(key, Buffer.from('hello storage'), 'text/plain');
    expect((await storage.download(key)).toString()).toBe('hello storage');

    await storage.delete(key);
    await expect(storage.download(key)).rejects.toThrow();
  });

  it('treats deleting a missing file as success', async () => {
    await expect(
      storage.delete(`tests/${randomUUID()}`),
    ).resolves.toBeUndefined();
  });
});
