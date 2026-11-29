const ISO_639_1: Record<string, string> = {
  eng: 'en',
  spa: 'es',
  jpn: 'ja',
  fra: 'fr',
  deu: 'de',
  ita: 'it',
  por: 'pt',
  kor: 'ko',
  zho: 'zh',
};

/** The ISO 639-1 code for a TheTVDB ISO 639-3 language, or null when it is missing or not mapped. */
export function tvdbLanguage(code: string | null | undefined): string | null {
  return code ? (ISO_639_1[code.toLowerCase()] ?? null) : null;
}
