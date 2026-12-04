// Types for fill-gift-prompt.mjs, so the app's TypeScript (the start function, the tests) can import it.

export type AnswerRule = { required: boolean; max?: number; oneOf?: string[] };

export declare const ANSWER_FIELDS: Readonly<{
  recipientName: AnswerRule;
  giverName: AnswerRule;
  relationship: AnswerRule;
  insideJoke: AnswerRule;
  place: AnswerRule;
  songTitle: AnswerRule;
  feel: AnswerRule & { oneOf: string[] };
  message: AnswerRule;
}>;

export declare class PromptInputError extends Error {}

export declare function quoteAnswers(answers: unknown): string;

export declare function fillGiftPrompt(
  template: string,
  gift: { giftId: string; photoCount: number; answers: Record<string, string> },
): string;
