import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type { Env } from '../config/env.schema.js';
import { type Embeddings, embedInBatches } from './embeddings.js';

const MODEL = 'text-embedding-3-small';

/**
 * Chunks per request. A chunk is up to ~500 tokens, so a batch stays far
 * below the API's limit of 300,000 tokens per request.
 */
const BATCH_SIZE = 100;

/** Embeddings from the OpenAI API. */
@Injectable()
export class OpenAiEmbeddings implements Embeddings {
  private readonly client: OpenAI | null;

  constructor(config: ConfigService<Env, true>) {
    const apiKey = config.get('OPENAI_API_KEY', { infer: true });
    // The SDK retries rate limits (429) and server errors (5xx) itself,
    // waiting longer after each attempt.
    this.client = apiKey ? new OpenAI({ apiKey, maxRetries: 4 }) : null;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const client = this.client;
    if (!client) {
      // Development without a key still runs; only indexing fails.
      throw new Error(
        'OPENAI_API_KEY is not set, so documents cannot be indexed',
      );
    }
    return embedInBatches(texts, BATCH_SIZE, async (batch) => {
      const response = await client.embeddings.create({
        model: MODEL,
        input: batch,
      });
      return response.data
        .sort((a, b) => a.index - b.index)
        .map((item) => item.embedding);
    });
  }
}
