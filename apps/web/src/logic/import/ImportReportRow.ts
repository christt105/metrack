import type { ImportItem, ImportMovieLibrary, ImportSeasonPreview } from '@metrack/domain';

/** One title an import can write, and what it would write. */
export interface ImportReportRow {
  key: string;
  /** The title in the library's language, or the one the file has. */
  title: string;
  year: number | null;
  /** What each season would be left at; empty for a movie. */
  seasons: ImportSeasonPreview[];
  /** Episodes or movies that would become watched. */
  added: number;
  /** Watched episodes the library already has. */
  known: number;
  /** The first and last day of what would be added; null when none has a day. */
  from: string | null;
  to: string | null;
  /** What to send to import it. */
  item: ImportItem;
  /** What a movie would be left at, when the history has more than its viewing. */
  movie?: Pick<ImportMovieLibrary, 'status' | 'rating'>;
  /** The titles of the history it comes from, when several may be joined in one. */
  sources?: string[];
  /** Set when the episodes are not in the history one by one but stand for a series marked whole, up to this day. */
  deducedUpTo?: string;
  /** Set when it was only found by its title, so the user has to confirm it. */
  doubtful?: true;
}
