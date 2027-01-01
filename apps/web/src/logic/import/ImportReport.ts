import type { MalExtras } from '@metrack/domain';
import type { ImportReportRow } from './ImportReportRow';
import type { LeftOutEntry } from './LeftOutEntry';
import type { UnmatchedTitle } from './UnmatchedTitle';
import type { UnplacedTitle } from './UnplacedTitle';

/** What importing a history would do, whatever service it comes from. Nothing has been written. */
export interface ImportReport {
  rows: ImportReportRow[];
  /** Titles whose watched episodes, or viewing, the library already has. */
  upToDate: number;
  /** Titles of the history with nothing watched. */
  unwatched: number;
  /** Titles marked as favourites, which metrack does not import. */
  favorites: number;
  unmatched: UnmatchedTitle[];
  /** Series with watched episodes that have no certain place on TMDB. */
  unplaced: UnplacedTitle[];
  /** Entries of a list that keeps no episode numbers, whole or in part, without a certain place on TMDB. */
  leftOut?: LeftOutEntry[];
  /** Lists of a kind that is not imported. */
  unsupportedLists?: number;
  /** What a MyAnimeList export has that is not imported. */
  extras?: MalExtras;
}
