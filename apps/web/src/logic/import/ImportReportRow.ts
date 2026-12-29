import type { ImportItem, ImportSeasonPreview } from '@metrack/domain';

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
}
