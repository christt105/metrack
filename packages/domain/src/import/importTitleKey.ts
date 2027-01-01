/** The form in which two titles of a game or book are compared: no case, accents or punctuation. Null when nothing is left. */
export function importTitleKey(title: string | null | undefined): string | null {
  const key = (title ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word !== '')
    .join(' ');
  return key === '' ? null : key;
}
