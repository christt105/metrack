const URL_PATTERN = /https?:\/\/[^\s<>"']+/i;
const TRAILING_PUNCTUATION = /[.,;:!?)\]}]+$/;

/** The first web address in a text, without the punctuation of the sentence around it, or null. */
export function firstUrl(text: string): string | null {
  const found = URL_PATTERN.exec(text)?.[0];
  return found ? found.replace(TRAILING_PUNCTUATION, '') : null;
}
