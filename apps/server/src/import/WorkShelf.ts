import type { EntityRef, ImportWorkLibrary } from '@metrack/domain';

/** The user's games or books, as an import reads and writes them. */
export interface WorkShelf {
  get(id: number): Promise<(ImportWorkLibrary & { id: number }) | undefined>;
  findByExternalId(externalId: string): Promise<(ImportWorkLibrary & { id: number }) | undefined>;
  update(id: number, state: ImportWorkLibrary): Promise<unknown>;
  add(externalId: string, state: ImportWorkLibrary): Promise<EntityRef>;
}
