import {
  planImportedWork,
  type ImportedWorkItem,
  type ImportOutcome,
  type ImportWorkKind,
  type ImportWorkLibrary,
} from '@metrack/domain';
import { IMPORT_BUDGET } from './IMPORT_BUDGET.js';
import type { SubrequestBudget } from './SubrequestBudget.js';
import type { WorkShelf } from './WorkShelf.js';

/**
 * Records an imported game or book as `planImportedWork` says. One the library lacks is added with its artwork linked
 * but not copied, and of one it has only the status and dates change. Nothing goes to the community feed or to the
 * pending reviews.
 */
export class WorkImporter {
  constructor(private readonly shelves: Partial<Record<ImportWorkKind, WorkShelf>>) {}

  async import(item: ImportedWorkItem, budget: SubrequestBudget): Promise<ImportOutcome> {
    const { key, kind } = item;
    const shelf = this.shelves[kind];
    if (!shelf) return this.failed(key, 'This server cannot import games');
    const cost = IMPORT_BUDGET[kind];
    if (!budget.fits(cost)) return { key, result: 'deferred', added: 0, rejected: 0 };
    budget.spend(cost);
    const stored =
      item.entryId !== null
        ? await shelf.get(item.entryId)
        : await shelf.findByExternalId(item.externalId ?? '');
    if (item.entryId !== null && !stored) return this.failed(key, 'It is not in your library');
    const state = planImportedWork(stored ? this.stateOf(stored) : null, item);
    if (!state) return { key, result: 'skipped', added: 0, rejected: 0 };
    let entryId: number;
    if (stored) {
      await shelf.update(stored.id, state);
      entryId = stored.id;
    } else if (item.externalId !== null) {
      entryId = (await shelf.add(item.externalId, state)).id;
    } else {
      return this.failed(key, 'It is not in your library');
    }
    return { key, result: 'imported', added: 0, changed: true, rejected: 0, entryId };
  }

  private stateOf({ status, startedAt, finishedAt, rating }: ImportWorkLibrary): ImportWorkLibrary {
    return { status, startedAt, finishedAt, rating };
  }

  private failed(key: string, error: string): ImportOutcome {
    return { key, result: 'failed', added: 0, rejected: 0, error };
  }
}
