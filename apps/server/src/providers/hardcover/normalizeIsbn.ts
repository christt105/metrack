/** The digits (and a final X) of an ISBN-10 or ISBN-13, or null when the text is neither. */
export function normalizeIsbn(isbn: string): { kind: 10 | 13; value: string } | null {
  const value = isbn.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{13}$/.test(value)) return { kind: 13, value };
  if (/^\d{9}[\dX]$/.test(value)) return { kind: 10, value };
  return null;
}
