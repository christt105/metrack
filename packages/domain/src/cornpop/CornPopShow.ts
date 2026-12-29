import type { ImportRef } from '../import/ImportRef.js';
import type { SourceWatch } from '../import/SourceWatch.js';

/** A series of a CornPop export. */
export interface CornPopShow {
  title: string;
  /** Null when the export names it in a way metrack cannot look up. */
  ref: ImportRef | null;
  favorite: boolean;
  /** How many episodes CornPop counted when it exported the file. */
  totalEpisodes: number | null;
  watched: SourceWatch[];
}
