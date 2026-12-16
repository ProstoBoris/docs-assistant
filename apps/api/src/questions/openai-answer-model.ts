import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { z } from 'zod';
import type { Env } from '../config/env.schema.js';
import type { AnswerModel, ModelAnswer, Source } from './answer-model.js';
import {
  ANSWER_FORMAT,
  ANSWER_INSTRUCTIONS,
  buildAnswerInput,
} from './prompt.js';

/** Checks the model's JSON, in case it was cut off or malformed. */
const replySchema = z.object({
  answer: z.string(),
  quotes: z.array(z.object({ source: z.number().int(), quote: z.string() })),
});

/** Answers from the OpenAI Responses API. */
@Injectable()
export class OpenAiAnswerModel implements AnswerModel {
  private readonly client: OpenAI | null;
  private readonly model: string;

  constructor(config: ConfigService<Env, true>) {
    const apiKey = config.get('OPENAI_API_KEY', { infer: true });
    // The SDK retries rate limits (429) and server errors (5xx) itself.
    // Someone is waiting for the answer, so it gives up sooner than
    // indexing does.
    this.client = apiKey
      ? new OpenAI({ apiKey, maxRetries: 2, timeout: 60_000 })
      : null;
    this.model = config.get('OPENAI_ANSWER_MODEL', { infer: true });
  }

  async answer(question: string, sources: Source[]): Promise<ModelAnswer> {
    if (!this.client) {
      throw new Error(
        'OPENAI_API_KEY is not set, so questions cannot be answered',
      );
    }
    const response = await this.client.responses.create({
      model: this.model,
      instructions: ANSWER_INSTRUCTIONS,
      input: buildAnswerInput(question, sources),
      // Finding the answer in a few passages needs little reasoning, and
      // less reasoning means a faster, cheaper answer.
      reasoning: { effort: 'low' },
      max_output_tokens: 2000,
      text: {
        format: {
          type: 'json_schema',
          name: 'cited_answer',
          schema: ANSWER_FORMAT,
          strict: true,
        },
      },
      // Don't keep the user's documents on OpenAI's side for later use.
      store: false,
    });
    const reply = replySchema.safeParse(parseJson(response.output_text));
    if (!reply.success || reply.data.answer.trim() === '') {
      throw new Error(
        `The model returned no usable answer (status: ${response.status})`,
      );
    }
    return { text: reply.data.answer.trim(), quotes: reply.data.quotes };
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
