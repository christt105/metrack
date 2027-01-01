import type { EntityRef, ImportWorkLibrary } from '@metrack/domain';

/** Adds a game IGDB knows to the user's library, with its artwork linked but not yet archived, and their own fields set. */
export interface ImportedGameAdder {
  addImported(externalId: string, entry: ImportWorkLibrary): Promise<EntityRef>;
}
