import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DataSource, IsNull, type EntityManager } from 'typeorm';
import type { Env } from '../config/env.schema.js';
import { RefreshToken } from './refresh-token.entity.js';

export type IssuedRefreshToken = { token: string; expiresAt: Date };

const TOKEN_BYTES = 32;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Issues and rotates refresh tokens. Every token works once: using it
 * returns a replacement, and presenting a used token again revokes its
 * whole family, because that means a copy of it is in someone else's hands.
 */
@Injectable()
export class RefreshTokensService {
  private readonly logger = new Logger(RefreshTokensService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Starts a new family, at login. */
  issue(userId: string): Promise<IssuedRefreshToken> {
    return this.create(this.dataSource.manager, userId, randomUUID());
  }

  /**
   * Exchanges a token for its replacement. Returns null if the token
   * is unknown, expired, or was already used.
   */
  rotate(
    token: string,
  ): Promise<{ userId: string; next: IssuedRefreshToken } | null> {
    return this.dataSource.transaction(async (manager) => {
      const tokens = manager.getRepository(RefreshToken);
      const current = await tokens.findOneBy({ tokenHash: hashToken(token) });
      if (!current) {
        return null;
      }

      // Marks the token as used only if nobody else has, so two requests
      // racing with the same token can't both get a replacement.
      const claimed = await tokens.update(
        { id: current.id, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
      if (claimed.affected !== 1) {
        this.logger.warn(
          `Reuse of refresh token detected; revoking family ${current.familyId}`,
        );
        await this.revokeFamily(manager, current.familyId);
        return null;
      }

      if (current.expiresAt <= new Date()) {
        return null;
      }

      const next = await this.create(manager, current.userId, current.familyId);
      await tokens.update(current.id, { replacedById: next.id });
      return { userId: current.userId, next };
    });
  }

  /** Signs out the session the token belongs to, at logout. */
  async revokeFamilyOf(token: string): Promise<void> {
    const current = await this.dataSource
      .getRepository(RefreshToken)
      .findOneBy({ tokenHash: hashToken(token) });
    if (current) {
      await this.revokeFamily(this.dataSource.manager, current.familyId);
    }
  }

  private async create(
    manager: EntityManager,
    userId: string,
    familyId: string,
  ): Promise<IssuedRefreshToken & { id: string }> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const days = this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    const expiresAt = new Date(Date.now() + days * DAY_MS);

    const tokens = manager.getRepository(RefreshToken);
    const saved = await tokens.save(
      tokens.create({
        userId,
        familyId,
        tokenHash: hashToken(token),
        expiresAt,
        revokedAt: null,
        replacedById: null,
      }),
    );
    return { id: saved.id, token, expiresAt };
  }

  private async revokeFamily(
    manager: EntityManager,
    familyId: string,
  ): Promise<void> {
    await manager
      .getRepository(RefreshToken)
      .update({ familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }
}

/**
 * A fast hash is enough here, unlike for passwords: the token is 32 random
 * bytes, so there is nothing to guess and no point in slowing hashing down.
 */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
