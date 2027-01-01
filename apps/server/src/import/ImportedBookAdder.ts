import type { EntityRef, ImportWorkLibrary } from '@metrack/domain';

/** Adds a book Open Library knows to the user's library, with its cover linked but not yet copied, and their own fields set. */
export interface ImportedBookAdder {
  addImported(externalId: string, entry: ImportWorkLibrary): Promise<EntityRef>;
}
