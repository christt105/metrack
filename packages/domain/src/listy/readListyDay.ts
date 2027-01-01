function isDayFirst(locale: string): boolean {
  try {
    const parts = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' })
      .formatToParts(new Date(Date.UTC(2000, 10, 22)))
      .map((part) => part.type);
    return parts.indexOf('day') < parts.indexOf('month');
  } catch {
    return true;
  }
}

/**
 * The day of a Listy date, or null when there is none or it is not a possible one. Listy writes `d/M/yy H:mm:ss` with
 * day and month in the order of `locale`, and `yyyy-MM-dd HH:mm:ss` for finished seasons; 1970 means no date.
 */
export function readListyDay(value: unknown, locale: string, latest: string): string | null {
  if (typeof value !== 'string') return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(value);
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/.exec(value);
  let year: number;
  let month: number;
  let day: number;
  if (iso) {
    [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (local) {
    const [first, second] = [Number(local[1]), Number(local[2])];
    [day, month] = isDayFirst(locale) ? [first, second] : [second, first];
    const written = Number(local[3]);
    year = local[3]?.length === 4 ? written : written + (written < 70 ? 2000 : 1900);
  } else {
    return null;
  }
  if (year <= 1970) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  const text = date.toISOString().slice(0, 10);
  return text > latest ? null : text;
}
