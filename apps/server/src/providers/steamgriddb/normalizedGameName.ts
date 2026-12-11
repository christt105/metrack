/** A game name reduced to its lowercase letters and digits, so that punctuation, dashes and accents do not tell two names apart. */
export function normalizedGameName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}
