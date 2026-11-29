/** The readable name of a language code: the dictionary's when it has one, else the platform's, else the code. */
export function languageName(
  code: string,
  names: Readonly<Record<string, string>>,
  appLanguage: string,
): string {
  const known = names[code.toLowerCase()];
  if (known) return known;
  try {
    return new Intl.DisplayNames([appLanguage], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}
