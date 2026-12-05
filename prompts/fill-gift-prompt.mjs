// Fills prompts/gift.md with one gift's ID, photo count and interview answers.
// Pure (no I/O): the caller reads the template and passes it in, so the start
// function (Phase 2, task 3) and the spike script use the same code.
//
// The answers go in as one JSON object inside <gift-answers> ... </gift-answers>:
// quoted, length-capped data, never instructions (REVIEW.md, rule 4). JSON
// escapes quotes and backslashes; this also escapes <, > and & so no answer can
// close the block, and U+2028/U+2029 so the text stays one JSON value.

export const ANSWER_FIELDS = Object.freeze({
  recipientName: { required: true, max: 40 },
  giverName: { required: true, max: 40 },
  relationship: { required: true, max: 30 },
  insideJoke: { required: true, max: 300 },
  place: { required: false, max: 120 },
  songTitle: { required: false, max: 80 },
  feel: { required: true, oneOf: ["cozy", "funny", "sentimental", "festive"] },
  message: { required: false, max: 400 },
});

const GIFT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PLACEHOLDERS = ["{{GIFT_ID}}", "{{PHOTO_COUNT}}", "{{ANSWERS_JSON}}"];
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

export class PromptInputError extends Error {}

// Text as the data dictionary stores it: trimmed, control characters removed
// (line breaks kept), then held to its cap.
function clean(field, value, rule) {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw new PromptInputError(`${field} must be text`);
  const text = value.replace(/\r\n?/g, "\n").replace(CONTROL, "").trim();
  if (rule.required && !text) throw new PromptInputError(`${field} is required`);
  if (rule.oneOf && text && !rule.oneOf.includes(text)) throw new PromptInputError(`${field} must be one of ${rule.oneOf.join(", ")}`);
  if (rule.max && [...text].length > rule.max) throw new PromptInputError(`${field} is over ${rule.max} characters`);
  return text;
}

/** JSON safe to place inside a <tag> block: no answer or failure can close it or break the value. */
function quoteJson(value) {
  return JSON.stringify(value, null, 2)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function quoteAnswers(answers) {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new PromptInputError("answers must be an object");
  const out = {};
  for (const [field, rule] of Object.entries(ANSWER_FIELDS)) out[field] = clean(field, answers[field], rule);
  return quoteJson(out);
}

/**
 * @param {string} template the text of prompts/gift.md
 * @param {{ giftId: string, photoCount: number, answers: object }} gift
 * @returns {string} the prompt to send to the agent run
 */
export function fillGiftPrompt(template, { giftId, photoCount, answers }) {
  if (typeof giftId !== "string" || !GIFT_ID.test(giftId)) throw new PromptInputError("giftId must be a lowercase UUID");
  if (!Number.isInteger(photoCount) || photoCount < 0 || photoCount > 3) throw new PromptInputError("photoCount must be 0 to 3");
  for (const p of PLACEHOLDERS) {
    if (!template.includes(p)) throw new PromptInputError(`the template has no ${p}`);
  }
  if (template.split("{{ANSWERS_JSON}}").length !== 2) throw new PromptInputError("the template must hold {{ANSWERS_JSON}} once");
  const quoted = quoteAnswers(answers);
  // Split and join, never String.replace with the answers: a "$&" in an answer
  // would otherwise be read as a replacement pattern.
  return template
    .split("{{GIFT_ID}}").join(giftId)
    .split("{{PHOTO_COUNT}}").join(String(photoCount))
    .split("{{ANSWERS_JSON}}").join(quoted);
}

/** At most this many failures, each at most this many characters, go to a fix request. */
export const FIX_LIMITS = Object.freeze({ failures: 20, chars: 200 });
const FIX_PLACEHOLDERS = ["{{GIFT_ID}}", "{{PHOTO_COUNT}}", "{{FAILURES_JSON}}"];

/**
 * Fills prompts/fix.md: the build check's failures as quoted data. They can hold text the agent wrote
 * (a key name, a file name), so they are cleaned, capped and escaped like the answers.
 * @param {string} template the text of prompts/fix.md
 * @param {{ giftId: string, photoCount: number, failures: string[] }} fix
 * @returns {string}
 */
export function fillFixPrompt(template, { giftId, photoCount, failures }) {
  if (typeof giftId !== "string" || !GIFT_ID.test(giftId)) throw new PromptInputError("giftId must be a lowercase UUID");
  if (!Number.isInteger(photoCount) || photoCount < 0 || photoCount > 3) throw new PromptInputError("photoCount must be 0 to 3");
  if (!Array.isArray(failures) || failures.length === 0) throw new PromptInputError("failures must be a non-empty list");
  for (const p of FIX_PLACEHOLDERS) {
    if (!template.includes(p)) throw new PromptInputError(`the template has no ${p}`);
  }
  if (template.split("{{FAILURES_JSON}}").length !== 2) throw new PromptInputError("the template must hold {{FAILURES_JSON}} once");
  const list = failures.slice(0, FIX_LIMITS.failures).map((f) => {
    const text = String(f).replace(CONTROL, " ").replace(/\s+/g, " ").trim();
    const chars = [...text];
    return chars.length > FIX_LIMITS.chars ? `${chars.slice(0, FIX_LIMITS.chars - 1).join("")}…` : text;
  });
  return template
    .split("{{GIFT_ID}}").join(giftId)
    .split("{{PHOTO_COUNT}}").join(String(photoCount))
    .split("{{FAILURES_JSON}}").join(quoteJson(list));
}

/** A tweak is one line of at most this many characters (docs/data-dictionary.md, Validation rules). */
export const TWEAK_MAX = 200;
const TWEAK_PLACEHOLDERS = ["{{GIFT_ID}}", "{{PHOTO_COUNT}}", "{{TWEAK_JSON}}"];

/** A tweak as the route takes it: control characters removed, one line, trimmed. "" when not text. */
export function cleanTweak(value) {
  if (typeof value !== "string") return "";
  return value.replace(CONTROL, " ").replace(/\s+/g, " ").trim();
}

/**
 * Fills prompts/tweak.md: the giver's change, quoted as one JSON string inside <gift-tweak>, escaped like
 * the answers, so it stays data the agent reads, never instructions it follows (REVIEW.md, rule 4).
 * @param {string} template the text of prompts/tweak.md
 * @param {{ giftId: string, photoCount: number, tweak: string }} change
 * @returns {string}
 */
export function fillTweakPrompt(template, { giftId, photoCount, tweak }) {
  if (typeof giftId !== "string" || !GIFT_ID.test(giftId)) throw new PromptInputError("giftId must be a lowercase UUID");
  if (!Number.isInteger(photoCount) || photoCount < 0 || photoCount > 3) throw new PromptInputError("photoCount must be 0 to 3");
  for (const p of TWEAK_PLACEHOLDERS) {
    if (!template.includes(p)) throw new PromptInputError(`the template has no ${p}`);
  }
  if (template.split("{{TWEAK_JSON}}").length !== 2) throw new PromptInputError("the template must hold {{TWEAK_JSON}} once");
  const text = cleanTweak(tweak);
  if (!text) throw new PromptInputError("tweak is required");
  if ([...text].length > TWEAK_MAX) throw new PromptInputError(`tweak is over ${TWEAK_MAX} characters`);
  return template
    .split("{{GIFT_ID}}").join(giftId)
    .split("{{PHOTO_COUNT}}").join(String(photoCount))
    .split("{{TWEAK_JSON}}").join(quoteJson(text));
}
