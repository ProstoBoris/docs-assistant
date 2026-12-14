/** A passage given to the model, numbered so the answer can cite it. */
export type Source = {
  /** 1, 2, 3… in the order the passages are shown to the model. */
  number: number;
  filename: string;
  page: number | null;
  content: string;
};

/**
 * Writes an answer from the given passages only, citing them as [1], [2]…
 * Code depends on this interface, not on OpenAI, so tests can use a fake
 * and the provider can be swapped.
 */
export interface AnswerModel {
  answer(question: string, sources: Source[]): Promise<string>;
}

/** Injection token, e.g. `@Inject(ANSWER_MODEL) model: AnswerModel`. */
export const ANSWER_MODEL = Symbol('ANSWER_MODEL');
