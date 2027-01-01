const FIRST_FILM_YEAR = 1888;

/**
 * The words and year to search for a Letterboxd slug, such as `the-matrix-1999`. A trailing number is a year
 * only when a film could have been released then.
 */
export function letterboxdSearch(
  slug: string,
  currentYear: number,
): { q: string; year: number | null } {
  const words = slug.split('-').filter(Boolean);
  const last = words.at(-1) ?? '';
  const year = Number(last);
  const dated =
    words.length > 1 && /^\d{4}$/.test(last) && year >= FIRST_FILM_YEAR && year <= currentYear + 5;
  return { q: (dated ? words.slice(0, -1) : words).join(' '), year: dated ? year : null };
}
