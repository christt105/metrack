import {
  planSync,
  withArchivedItems,
  type EntityRef,
  type SyncApplyResult,
  type SyncPlan,
} from '@metrack/domain';
import { EntryWriteConflict } from '../storage/EntryWriteConflict.js';
import type { ReviewSubject } from '../storage/repositories/ReviewSubject.js';
import type { LibrarySource } from './LibrarySource.js';
import type { PlaybackSource } from './PlaybackSource.js';
import type { SeriesIndexBuilder } from './SeriesIndexBuilder.js';
import type { SyncApplier } from './SyncApplier.js';
import type { SyncTargets } from './SyncTargets.js';
import { loadSyncState } from './loadSyncState.js';

export interface SyncServiceOptions {
  timeZone: string;
  now?: () => Date;
  /** Fetches provider metadata and artwork for a title the sync created. A failure does not undo the sync. */
  refreshCreated?: (ref: EntityRef) => Promise<unknown>;
  /** Tells the user in scope about the titles the sync left pending review. A failure does not undo the sync. */
  notifyPending?: (subjects: ReviewSubject[]) => Promise<unknown>;
}

/** Compares Jellyfin playback with the stored tracking. `report` never writes; `apply` always recomputes the plan first. */
export class SyncService {
  private readonly now: () => Date;

  constructor(
    private readonly library: LibrarySource,
    private readonly playback: PlaybackSource,
    private readonly indexes: SeriesIndexBuilder | undefined,
    private readonly targets: SyncTargets,
    private readonly applier: SyncApplier,
    private readonly options: SyncServiceOptions,
  ) {
    this.now = options.now ?? (() => new Date());
  }

  async report(): Promise<SyncPlan> {
    const [library, plays, companionPlays, archived] = await Promise.all([
      this.library.load(),
      this.playback.listPlays(),
      this.playback.listCompanionPlays?.(),
      this.playback.listArchivedItems?.(),
    ]);
    const now = this.now();
    const input = withArchivedItems(
      {
        movies: library.movies,
        series: library.series,
        plays,
        ...(companionPlays ? { companionPlays } : {}),
        state: await loadSyncState(this.targets),
        today: now.toISOString().slice(0, 10),
        now: now.toISOString(),
        timeZone: this.options.timeZone,
      },
      archived,
    );
    return planSync({ ...input, ...(await this.indexes?.build(input)) });
  }

  async apply(): Promise<{ plan: SyncPlan; result: SyncApplyResult }> {
    const { plan, outcome } = await this.applyCurrentPlan();
    const { result, created, pending } = outcome;
    const refresh = this.options.refreshCreated;
    if (refresh) {
      for (const ref of created) await refresh(ref).catch(() => undefined);
    }
    if (pending.length > 0) await this.options.notifyPending?.(pending).catch(() => undefined);
    return { plan, result };
  }

  private async applyCurrentPlan() {
    for (let attempt = 0; ; attempt += 1) {
      const plan = await this.report();
      try {
        return { plan, outcome: await this.applier.apply(plan) };
      } catch (error) {
        if (!(error instanceof EntryWriteConflict) || attempt === 2) throw error;
      }
    }
  }
}
