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

export declare const FIX_LIMITS: Readonly<{ failures: number; chars: number }>;

export declare function fillFixPrompt(
  template: string,
  fix: { giftId: string; photoCount: number; failures: string[] },
): string;

export declare const TWEAK_MAX: number;

export declare function cleanTweak(value: unknown): string;

export declare function fillTweakPrompt(
  template: string,
  change: { giftId: string; photoCount: number; tweak: string },
): string;
