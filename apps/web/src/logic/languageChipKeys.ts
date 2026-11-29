import { NO_LANGUAGE } from './noLanguage';

/** The language keys offered as chips: the user's language, English and no language, without repeats. */
export function languageChipKeys(userLanguage: string): string[] {
  return [...new Set([userLanguage, 'en', NO_LANGUAGE])];
}
