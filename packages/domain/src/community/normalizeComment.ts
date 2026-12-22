import { COMMENT_LIMITS } from './COMMENT_LIMITS.js';

/**
 * The plain text to store for a typed comment: trimmed, with `\n` line breaks and no other control characters
 * than tabs. Null when nothing is left or it is too long.
 */
export function normalizeComment(typed: string): string | null {
  const text = typed
    .replace(/\r\n?/g, '\n')
    .replace(/\p{Cc}/gu, (character) => (character === '\n' || character === '\t' ? character : ''))
    .trim();
  return text === '' || [...text].length > COMMENT_LIMITS.characters ? null : text;
}
