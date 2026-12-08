/** Number, date and plural formatting of the yearly summary in one locale. */
export function wrappedFormat(locale: string) {
  const integer = new Intl.NumberFormat(locale);
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const rules = new Intl.PluralRules(locale);
  const utc = (date: string) => new Date(`${date}T00:00:00Z`);
  const longDate = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' });
  const mediumDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const dayMonth = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'UTC' });
  const month = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  const monthShort = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  return {
    num: (n: number) => integer.format(n),
    decimal: (n: number) => decimal.format(n),
    plural: (n: number, one: string, other: string) =>
      `${integer.format(n)} ${rules.select(n) === 'one' ? one : other}`,
    word: (n: number, one: string, other: string) => (rules.select(n) === 'one' ? one : other),
    hours: (minutes: number) =>
      minutes < 60
        ? `${integer.format(minutes)} min`
        : `${integer.format(Math.round(minutes / 60))} h`,
    longDate: (date: string) => longDate.format(utc(date)),
    mediumDate: (date: string) => mediumDate.format(utc(date)),
    dayMonth: (date: string) => dayMonth.format(utc(date)),
    dayOnly: (date: string) => day.format(utc(date)),
    monthOf: (date: string) => month.format(utc(date)),
    monthShort: (value: string) => monthShort.format(utc(`${value}-01`)),
    monthName: (value: string) => month.format(utc(`${value}-01`)),
    weekdayName: (index: number) => weekday.format(utc(`2024-01-0${index + 1}`)),
    upper: (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1),
    lower: (text: string) => text.toLocaleLowerCase(locale),
  };
}
