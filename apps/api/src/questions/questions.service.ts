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
  ) {}

  async ask(user: AuthUser, question: string): Promise<AnswerResponse> {
    const [embedding] = await this.unlessUnavailable(
      this.embeddings.embed([question]),
    );
    const chunks = await this.search.nearest(
      user.id,
      embedding,
      SOURCES_PER_QUESTION,
    );
    if (chunks.length === 0) {
      return { answer: NO_DOCUMENTS_ANSWER, citations: [] };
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

    const { text, sourceNumbers } = renumberCitations(raw, chunks.length);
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
