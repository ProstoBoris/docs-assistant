import type { AnswerModel, Source } from '../src/questions/answer-model.js';

/** Stands in for OpenAI in tests, and records what it was asked. */
export class FakeAnswerModel implements AnswerModel {
  /** The answer to give; cites the first passage unless changed. */
  reply: (sources: Source[]) => string = () => 'From the documents [1].';
  failWith: Error | null = null;
  questions: string[] = [];
  lastSources: Source[] = [];

  async answer(question: string, sources: Source[]): Promise<string> {
    this.questions.push(question);
    this.lastSources = sources;
    if (this.failWith) {
      throw this.failWith;
    }
    return this.reply(sources);
  }
}
