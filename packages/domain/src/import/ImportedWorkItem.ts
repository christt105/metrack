import type { ImportWorkKind } from './ImportWorkKind.js';

/** A game or book to import, already matched: planned, or completed. */
export interface ImportedWorkItem {
  kind: ImportWorkKind;
  /** Names the item in the answer; the client chooses it. */
  key: string;
  /** The IGDB game id or the Open Library work id; null when only `entryId` names it. */
  externalId: string | null;
  /** The entry of the user's library to write to, when they already have it. */
  entryId: number | null;
  completed: boolean;
  /** ISO `YYYY-MM-DD`, or null when it was finished on an unknown date. */
  completedOn: string | null;
}
