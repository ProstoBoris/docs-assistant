import type {
  AnswerModel,
  ModelAnswer,
  Source,
  SupportingQuote,
} from '../src/questions/answer-model.js';

/** Stands in for OpenAI in tests, and records what it was asked. */
export class FakeAnswerModel implements AnswerModel {
  /** The answer to give; cites the first passage unless changed. */
  reply: (sources: Source[]) => string = () => 'From the documents [1].';
  /** The supporting quotes to give with it; none unless changed. */
  quote: (sources: Source[]) => SupportingQuote[] = () => [];
  failWith: Error | null = null;
  questions: string[] = [];
  lastSources: Source[] = [];

  async answer(question: string, sources: Source[]): Promise<ModelAnswer> {
    this.questions.push(question);
    this.lastSources = sources;
    if (this.failWith) {
      throw this.failWith;
    }
    return { text: this.reply(sources), quotes: this.quote(sources) };
  }
}
