import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, type EntityManager } from 'typeorm';
import type { Env } from '../config/env.schema.js';
import type { QuotaResponse } from './quota.response.js';

/** A question counted against a quota, which can be given back. */
export type QuotaTicket = { entryId: string; quota: QuotaResponse };

export const QUOTA_EXCEEDED = "You've used all your questions for today.";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Limits how many questions each user asks in any 24 hours, which caps
 * what one account can spend on OpenAI.
 */
@Injectable()
export class QuestionQuota {
  private readonly limit: number;

  constructor(
    private readonly dataSource: DataSource,
    config: ConfigService<Env, true>,
  ) {
    this.limit = config.get('QUESTIONS_PER_DAY', { infer: true });
  }

  /** The user's quota, without using any of it. */
  status(userId: string): Promise<QuotaResponse> {
    return this.read(this.dataSource.manager, userId);
  }

  /**
   * Counts one question against the user's quota, or throws 429 if none
   * are left.
   */
  async take(userId: string): Promise<QuotaTicket> {
    return this.dataSource.transaction(async (manager) => {
      // Two questions sent at once by the same user would otherwise both
      // see the last free slot. The lock lasts until the transaction ends.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [userId],
      );
      // Entries older than a day never count again.
      await manager.query(
        `DELETE FROM question_log
         WHERE user_id = $1 AND asked_at <= now() - interval '24 hours'`,
        [userId],
      );
      const before = await this.read(manager, userId);
      if (before.remaining === 0) {
        throw new HttpException(
          { message: QUOTA_EXCEEDED, resetsAt: before.resetsAt },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      const [entry] = await manager.query<{ id: string; asked_at: Date }[]>(
        'INSERT INTO question_log (user_id) VALUES ($1) RETURNING id, asked_at',
        [userId],
      );
      return {
        entryId: entry.id,
        quota: {
          limit: this.limit,
          remaining: before.remaining - 1,
          resetsAt:
            before.resetsAt ??
            new Date(entry.asked_at.getTime() + DAY_MS).toISOString(),
        },
      };
    });
  }

  /**
   * Gives a question back, for when it couldn't be answered or cost
   * nothing to answer, and returns the quota after that.
   */
  async giveBack(ticket: QuotaTicket, userId: string): Promise<QuotaResponse> {
    await this.dataSource.query('DELETE FROM question_log WHERE id = $1', [
      ticket.entryId,
    ]);
    return this.status(userId);
  }

  private async read(
    manager: EntityManager,
    userId: string,
  ): Promise<QuotaResponse> {
    const [row] = await manager.query<{ used: number; oldest: Date | null }[]>(
      `SELECT count(*)::int AS used, min(asked_at) AS oldest
       FROM question_log
       WHERE user_id = $1 AND asked_at > now() - interval '24 hours'`,
      [userId],
    );
    return {
      limit: this.limit,
      remaining: Math.max(0, this.limit - row.used),
      resetsAt: row.oldest
        ? new Date(row.oldest.getTime() + DAY_MS).toISOString()
        : null,
    };
  }
}
