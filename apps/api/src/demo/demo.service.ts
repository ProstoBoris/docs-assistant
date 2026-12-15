import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { DataSource } from 'typeorm';
import { PasswordHasher } from '../auth/password-hasher.js';
import type { Env } from '../config/env.schema.js';
import { Document } from '../documents/document.entity.js';
import { DocumentsService } from '../documents/documents.service.js';
import { User } from '../users/user.entity.js';

export const DEMO_EMAIL = 'demo@docs-assistant.invalid';

/** The sample documents, copied next to the compiled code by nest build. */
const SAMPLES_DIR = new URL('./samples/', import.meta.url);

/** Any fixed number, to name the advisory lock taken while setting up. */
const SETUP_LOCK = 4_242_001;

/**
 * Sets up the shared demo account that visitors use without signing up:
 * the account itself and its sample documents, which are indexed like any
 * upload. Runs when the app starts, if DEMO_ENABLED is set.
 */
@Injectable()
export class DemoService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DemoService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly documents: DocumentsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.get('DEMO_ENABLED', { infer: true })) {
      return;
    }
    try {
      await this.setUp();
    } catch (error) {
      // The rest of the app works without the demo, so keep it running.
      this.logger.error('Could not set up the demo account', error);
    }
  }

  /**
   * Creates the demo account if it's missing, and uploads any sample
   * document it doesn't have yet. Safe to run any number of times.
   */
  async setUp(): Promise<void> {
    // Several app instances can start at once. The lock makes them take
    // turns, so the account and its documents are created only once. It
    // belongs to this one connection, which is why the lock and unlock
    // go through the same query runner.
    const lock = this.dataSource.createQueryRunner();
    await lock.connect();
    try {
      await lock.query(`SELECT pg_advisory_lock(${SETUP_LOCK})`);
      try {
        await this.createAccountAndDocuments();
      } finally {
        await lock.query(`SELECT pg_advisory_unlock(${SETUP_LOCK})`);
      }
    } finally {
      await lock.release();
    }
  }

  private async createAccountAndDocuments(): Promise<void> {
    const manager = this.dataSource.manager;
    let demo = await manager.findOneBy(User, { isDemo: true });
    if (!demo) {
      demo = await manager.save(
        manager.create(User, {
          email: DEMO_EMAIL,
          displayName: 'Demo visitor',
          // Nobody knows this password, so nobody can log in with it;
          // POST /api/auth/demo is the only way in.
          passwordHash: await new PasswordHasher().hash(
            randomBytes(32).toString('base64url'),
          ),
          isDemo: true,
        }),
      );
      this.logger.log('Created the demo account');
    }

    const existing = new Set(
      (await manager.findBy(Document, { ownerId: demo.id })).map(
        (document) => document.filename,
      ),
    );
    const owner = { id: demo.id, demo: true };
    for (const filename of (await readdir(SAMPLES_DIR)).sort()) {
      if (existing.has(filename)) {
        continue;
      }
      const buffer = await readFile(new URL(filename, SAMPLES_DIR));
      await this.documents.upload(owner, { originalname: filename, buffer });
      this.logger.log(`Added the demo document ${filename}`);
    }
  }
}
