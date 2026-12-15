import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthUser } from '../auth/auth-user.js';
import type { Env } from '../config/env.schema.js';
import type { QuotaResponse } from './quota.response.js';

/** A question counted against a quota, which can be given back. */
export type QuotaTicket = { entryId: string; quota: QuotaResponse };

/** Who is asking: the account, and for the demo, the visitor's address. */
export type Asker = { user: AuthUser; ip: string };

export const QUOTA_EXCEEDED = "You've used all your questions for today.";
export const DEMO_QUOTA_EXCEEDED =
  "You've used all the demo's questions for today. Create a free account to keep asking.";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Questions counted in the last 24 hours, and when the oldest was asked. */
type Usage = { used: number; oldest: Date | null };

/**
 * Limits how many questions are asked in any 24 hours, which caps what can
 * be spent on OpenAI. Each account has its own limit. The demo account is
 * shared, so it is limited per visitor (by IP address) and in total.
 */
@Injectable()
export class QuestionQuota {
  private readonly perUser: number;
  private readonly demoPerIp: number;
  private readonly demoTotal: number;

  constructor(
    private readonly dataSource: DataSource,
    config: ConfigService<Env, true>,
  ) {
    this.perUser = config.get('QUESTIONS_PER_DAY', { infer: true });
    this.demoPerIp = config.get('DEMO_QUESTIONS_PER_IP', { infer: true });
    this.demoTotal = config.get('DEMO_QUESTIONS_PER_DAY', { infer: true });
  }

  /** The asker's quota, without using any of it. */
  status(asker: Asker): Promise<QuotaResponse> {
    return this.read(this.dataSource.manager, asker);
  }

  /**
   * Counts one question against the asker's quota, or throws 429 if none
   * are left.
   */
  async take(asker: Asker): Promise<QuotaTicket> {
    const { user, ip } = asker;
    return this.dataSource.transaction(async (manager) => {
      // Two questions sent at once by the same account would otherwise
      // both see the last free slot. The lock lasts until the transaction
      // ends.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [user.id],
      );
      // Entries older than a day never count again.
      await manager.query(
        `DELETE FROM question_log
         WHERE user_id = $1 AND asked_at <= now() - interval '24 hours'`,
        [user.id],
      );
      const before = await this.read(manager, asker);
      if (before.remaining === 0) {
        throw new HttpException(
          {
            message: user.demo ? DEMO_QUOTA_EXCEEDED : QUOTA_EXCEEDED,
            resetsAt: before.resetsAt,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      const [entry] = await manager.query<{ id: string; asked_at: Date }[]>(
        `INSERT INTO question_log (user_id, ip) VALUES ($1, $2)
         RETURNING id, asked_at`,
        [user.id, user.demo ? ip : null],
      );
      return {
        entryId: entry.id,
        quota: {
          limit: before.limit,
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
  async giveBack(ticket: QuotaTicket, asker: Asker): Promise<QuotaResponse> {
    await this.dataSource.query('DELETE FROM question_log WHERE id = $1', [
      ticket.entryId,
    ]);
    return this.status(asker);
  }

  private async read(
    manager: EntityManager,
    { user, ip }: Asker,
  ): Promise<QuotaResponse> {
    const mine = await this.usage(manager, user.id, user.demo ? ip : null);
    if (!user.demo) {
      return describe(this.perUser, mine);
    }
    // A demo visitor sees their own limit, unless all visitors together
    // have used up the demo first.
    const own = describe(this.demoPerIp, mine);
    const everyone = describe(
      this.demoTotal,
      await this.usage(manager, user.id, null),
    );
    return everyone.remaining < own.remaining
      ? { ...own, remaining: everyone.remaining, resetsAt: everyone.resetsAt }
      : own;
  }

  /** Questions in the last 24 hours by the account, or by one address. */
  private async usage(
    manager: EntityManager,
    userId: string,
    ip: string | null,
  ): Promise<Usage> {
    const [row] = await manager.query<Usage[]>(
      `SELECT count(*)::int AS used, min(asked_at) AS oldest
       FROM question_log
       WHERE user_id = $1 AND asked_at > now() - interval '24 hours'
         AND ($2::varchar IS NULL OR ip = $2)`,
      [userId, ip],
    );
    return row;
  }
}

function describe(limit: number, { used, oldest }: Usage): QuotaResponse {
  return {
    limit,
    remaining: Math.max(0, limit - used),
    resetsAt: oldest ? new Date(oldest.getTime() + DAY_MS).toISOString() : null,
  };
}
