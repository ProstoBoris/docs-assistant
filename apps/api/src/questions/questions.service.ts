import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { EMBEDDINGS, type Embeddings } from '../embeddings/embeddings.js';
import { ANSWER_MODEL, type AnswerModel } from './answer-model.js';
import type { AnswerResponse } from './answer.response.js';
import { ChunkSearch } from './chunk-search.js';
import { renumberCitations } from './citations.js';
import { findQuote } from './highlight.js';
import { QuestionQuota, type Asker } from './question-quota.js';

/**
 * Passages given to the model per question. More finds answers spread
 * across a document, but costs more and gives the model more to misread.
 */
const SOURCES_PER_QUESTION = 6;

export const NO_DOCUMENTS_ANSWER =
  'You have no indexed documents yet. Upload a document and ask again once it shows "Ready".';

const UNAVAILABLE =
  'Questions cannot be answered right now. Try again in a minute.';

/**
 * Answers a question from the user's own documents: finds the passages
 * closest to it, has the model answer from them alone, and returns the
 * passages it cited.
 */
@Injectable()
export class QuestionsService {
  private readonly logger = new Logger(QuestionsService.name);

  constructor(
    @Inject(EMBEDDINGS) private readonly embeddings: Embeddings,
    @Inject(ANSWER_MODEL) private readonly model: AnswerModel,
    private readonly search: ChunkSearch,
    private readonly quota: QuestionQuota,
  ) {}

  /**
   * Counts the question against the user's quota first, and gives it back
   * if it couldn't be answered or needed no answer from the model.
   */
  async ask(asker: Asker, question: string): Promise<AnswerResponse> {
    const { user } = asker;
    const ticket = await this.quota.take(asker);
    let result: Omit<AnswerResponse, 'quota'> | null;
    try {
      result = await this.answer(user, question);
    } catch (error) {
      await this.quota.giveBack(ticket, asker);
      throw error;
    }
    if (result === null) {
      return {
        answer: NO_DOCUMENTS_ANSWER,
        citations: [],
        quota: await this.quota.giveBack(ticket, asker),
      };
    }
    return { ...result, quota: ticket.quota };
  }

  /** The answer, or null when the user has no indexed passages. */
  private async answer(
    user: AuthUser,
    question: string,
  ): Promise<Omit<AnswerResponse, 'quota'> | null> {
    const [embedding] = await this.unlessUnavailable(
      this.embeddings.embed([question]),
    );
    const chunks = await this.search.nearest(
      user.id,
      embedding,
      SOURCES_PER_QUESTION,
    );
    if (chunks.length === 0) {
      return null;
    }

    const raw = await this.unlessUnavailable(
      this.model.answer(
        question,
        chunks.map((chunk, i) => ({
          number: i + 1,
          filename: chunk.filename,
          page: chunk.page,
          content: chunk.content,
        })),
      ),
    );

    const { text, sourceNumbers } = renumberCitations(raw.text, chunks.length);
    return {
      answer: text,
      citations: sourceNumbers.map((sourceNumber, i) => {
        const chunk = chunks[sourceNumber - 1];
        return {
          number: i + 1,
          documentId: chunk.documentId,
          filename: chunk.filename,
          page: chunk.page,
          passage: chunk.content,
          // The first of the model's quotes from this passage that really
          // is in it. A quote the model made up is never highlighted.
          highlight:
            raw.quotes
              .filter((quote) => quote.source === sourceNumber)
              .map((quote) => findQuote(chunk.content, quote.quote))
              .find((found) => found !== null) ?? null,
        };
      }),
    };
  }

  /**
   * Turns a failure of OpenAI (an outage, a rate limit, a missing key)
   * into a 503 the user can act on, and logs the details.
   */
  private async unlessUnavailable<T>(call: Promise<T>): Promise<T> {
    try {
      return await call;
    } catch (error) {
      this.logger.error('Could not answer a question', error);
      throw new ServiceUnavailableException(UNAVAILABLE);
    }
  }
}
