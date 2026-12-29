import type { CornPopMovie } from './CornPopMovie.js';
import type { CornPopShow } from './CornPopShow.js';

/** What metrack reads of a CornPop export, `schemaVersion` 1. */
export interface CornPopExport {
  /** The day the file was made, ISO `YYYY-MM-DD`. */
  exportedOn: string;
  shows: CornPopShow[];
  movies: CornPopMovie[];
}
