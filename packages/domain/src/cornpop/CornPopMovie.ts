import type { ImportRef } from '../import/ImportRef.js';

/** A movie of a CornPop export. */
export interface CornPopMovie {
  title: string;
  year: number | null;
  /** Null when the export names it in a way metrack cannot look up. */
  ref: ImportRef | null;
  favorite: boolean;
  watched: boolean;
  /** ISO `YYYY-MM-DD`, or null when it was watched on an unknown date. */
  watchedOn: string | null;
}
