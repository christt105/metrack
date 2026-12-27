/** The texts of the shared image in one language. Count labels get the count, only to pick the singular or the plural. */
export interface WrappedImageTexts {
  kicker: (year: number) => string;
  title: (name: string, year: number, inProgress: boolean) => string;
  hours: (minutes: number) => string;
  days: (minutes: number) => string | null;
  num: (n: number) => string;
  movies: (n: number) => string;
  episodes: (n: number) => string;
  seasons: (n: number) => string;
  games: (n: number) => string;
  books: (n: number) => string;
  reviews: (n: number) => string;
  activeDays: (n: number) => string;
  binge: string;
  gameOfYear: string;
  genre: string;
  month: string;
  seasonTitle: (title: string, n: number) => string;
  monthName: (month: string) => string;
  period: (start: string, end: string) => string;
  shareTitle: (year: number) => string;
}
