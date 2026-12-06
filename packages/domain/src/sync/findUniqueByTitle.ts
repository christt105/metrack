import { slugifyName } from '../filler/slugifyName.js';

/**
 * The only item whose title or original title is `title` ignoring case, accents and punctuation, and whose year is
 * at most one apart from `year` when both are known. Undefined when none or several are.
 */
export function findUniqueByTitle<T>(
  items: readonly T[],
  title: string,
  year: number | null,
  describe: (item: T) => { titles: readonly (string | null)[]; year: number | null },
): T | undefined {
  const wanted = slugifyName(title);
  if (wanted === '') return undefined;
  const found = items.filter((item) => {
    const own = describe(item);
    if (year !== null && own.year !== null && Math.abs(year - own.year) > 1) return false;
    return own.titles.some((name) => name !== null && slugifyName(name) === wanted);
  });
  return found.length === 1 ? found[0] : undefined;
}
