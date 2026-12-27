import type { WrappedBestList } from './WrappedBestList.js';
import type { WrappedBooks } from './WrappedBooks.js';
import type { WrappedCalendar } from './WrappedCalendar.js';
import type { WrappedComparison } from './WrappedComparison.js';
import type { WrappedDatedItem } from './WrappedDatedItem.js';
import type { WrappedGames } from './WrappedGames.js';
import type { WrappedGenre } from './WrappedGenre.js';
import type { WrappedItem } from './WrappedItem.js';
import type { WrappedMovies } from './WrappedMovies.js';
import type { WrappedSeriesCards } from './WrappedSeriesCards.js';
import type { WrappedTime } from './WrappedTime.js';
import type { WrappedTotals } from './WrappedTotals.js';
import type { WrappedWriting } from './WrappedWriting.js';

/**
 * One user's summary of a period, plain JSON. Only dated things count: what has no date cannot be placed in a period and only shows in `undatedCount`, the completed items of the library without a finish date. `datedCount` counts the calendar things (see `WrappedCalendar`) plus the games played in it that are not on the calendar; `thin` is set when it is too small for the full set of cards. `previous` is null when the previous period has no dated things. `covers` are the items the closing card shows.
 */
export interface WrappedSummary {
  year: number;
  start: string;
  end: string;
  /** Whether the year is still running on the day the summary is told (see `wrappedAsOf`). */
  inProgress: boolean;
  thin: boolean;
  datedCount: number;
  undatedCount: number;
  totals: WrappedTotals;
  time: WrappedTime;
  calendar: WrappedCalendar;
  genres: WrappedGenre[];
  series: WrappedSeriesCards;
  best: WrappedBestList[];
  movies: WrappedMovies;
  games: WrappedGames;
  books: WrappedBooks;
  writing: WrappedWriting;
  first: WrappedDatedItem | null;
  last: WrappedDatedItem | null;
  previous: WrappedComparison | null;
  covers: WrappedItem[];
}
