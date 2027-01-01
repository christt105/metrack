import type { ImportWorkLibrary } from './ImportWorkLibrary.js';

/** A game or book a title of a history may be, from the provider or from the user's library. */
export interface ImportWorkCandidate {
  /** The IGDB game id or the Open Library work id, as text; null for a library entry that has none. */
  externalId: string | null;
  /** The entry of the user's library, when they already have it. */
  entryId: number | null;
  /** The titles it is known by; the first is the one shown. */
  titles: string[];
  year: number | null;
  /** The authors of a book; empty for a game. */
  authors: string[];
  library: ImportWorkLibrary | null;
}
