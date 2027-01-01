import type { ImportReportRow } from './ImportReportRow';

/** What one game or book of a list was matched to, before knowing which titles share a match. */
export interface ImportWorkClaim {
  /** The title the list has. */
  title: string;
  /** Names the game or book matched. */
  key: string;
  doubtful: boolean;
  /** What importing it would write; null when the library already has it all. */
  row: ImportReportRow | null;
}
