import {
  buildNextEpisodeRow,
  latestViewingDate,
  sortNextRows,
  DEFAULT_NEXT_STALE_AFTER_DAYS,
  pickNextSeason,
  listReturningPicks,
  type NextEpisodeRow,
  type NextEpisodesResponse,
  type NextSeasonPick,
  type Season,
} from '@metrack/domain';
import { isHiddenFromNext } from './isHiddenFromNext.js';
import type { NextEpisodesDeps } from './NextEpisodesDeps.js';

interface Candidate {
  seriesId: number;
  picks: NextSeasonPick[];
}

/**
 * The episode that is next for each series of the user. Series are chosen from their season entries first, so the
 * watches, the catalog and the filler classification are only read for the picked season of a series that has
 * something to watch. A series with nothing to watch next can come back through a completed season with episodes
 * yet to air. Nothing is fetched from a provider: a season without a stored catalog answers by number.
 */
export class NextEpisodesService {
  private readonly now: () => Date;

  constructor(private readonly deps: NextEpisodesDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /** The rows for every series of the user, or only the one of `seriesId` (an empty list when it has none). */
  async list(seriesId?: number): Promise<NextEpisodesResponse> {
    const seasons =
      seriesId === undefined
        ? await this.deps.seasons.list()
        : await this.deps.seasons.listBySeries(seriesId);
    const marks = await this.deps.series.listNextMarks();
    const staleAfterDays = await this.staleAfterDays();
    const today = this.now().toISOString().slice(0, 10);
    const candidates = await this.candidates(seasons, today);
    const series = new Map(
      (await this.deps.series.getMany(candidates.map((c) => c.seriesId))).map((s) => [s.id, s]),
    );
    const rows: NextEpisodeRow[] = [];
    for (const { seriesId: id, picks } of candidates) {
      const owner = series.get(id);
      if (!owner) continue;
      const entry = await this.deps.watches.getEntry(id);
      if (isHiddenFromNext(marks.get(id)?.hiddenAt ?? undefined, entry?.lastActivityAt ?? null))
        continue;
      const watches = entry?.watched ?? {};
      for (const pick of picks) {
        const catalog = await this.deps.catalog.get(pick.season.id);
        const row = buildNextEpisodeRow({
          series: owner,
          pick,
          catalog:
            catalog?.complete === true && catalog.episodes.length > 0
              ? {
                  episodes: catalog.episodes,
                  source: catalog.source,
                  fetchedAt: catalog.fetchedAt,
                }
              : undefined,
          watches,
          skipped: entry?.skipped ?? [],
          filler:
            catalog === undefined
              ? {}
              : ((await this.deps.filler.get(pick.season.id))?.categories ?? {}),
          today,
          lastActivityAt: entry?.lastActivityAt ?? null,
          pinned: marks.get(id)?.pinnedAt != null,
          latestViewing: latestViewingDate(watches),
          staleAfterDays,
        });
        if (row) {
          rows.push(row);
          break;
        }
      }
    }
    return { rows: sortNextRows(rows) };
  }

  /** Takes the series off the list until something of it is marked or skipped; false when it is not in the library. */
  async hide(seriesId: number): Promise<boolean> {
    return this.deps.series.setNextHidden(seriesId, this.now().toISOString());
  }

  /** Puts a series taken off the list back; false when it is not in the library. */
  async unhide(seriesId: number): Promise<boolean> {
    return this.deps.series.setNextHidden(seriesId, null);
  }

  /** Pins a series to the top of the list, showing it again if it was taken off; false when it is not in the library. */
  async pin(seriesId: number): Promise<boolean> {
    return this.deps.series.setNextPinned(seriesId, this.now().toISOString());
  }

  /** Unpins a series; false when it is not in the library. */
  async unpin(seriesId: number): Promise<boolean> {
    return this.deps.series.setNextPinned(seriesId, null);
  }

  private async staleAfterDays(): Promise<number | null> {
    const settings = await this.deps.settings.get(this.deps.scope.userId());
    return settings === undefined ? DEFAULT_NEXT_STALE_AFTER_DAYS : settings.nextStaleAfterDays;
  }

  /**
   * The seasons that can give each series its row. The catalogs of completed seasons are only looked at for the
   * series with nothing to watch next that a returning season could bring back, in one query for all of them.
   */
  private async candidates(seasons: readonly Season[], today: string): Promise<Candidate[]> {
    const bySeries = new Map<number, Season[]>();
    for (const season of seasons) {
      const list = bySeries.get(season.seriesId) ?? [];
      list.push(season);
      bySeries.set(season.seriesId, list);
    }
    const found: Candidate[] = [];
    const returnable: Candidate[] = [];
    for (const [seriesId, own] of bySeries) {
      const pick = pickNextSeason(own, today);
      if (pick) {
        found.push({ seriesId, picks: [pick] });
        continue;
      }
      const picks = listReturningPicks(own, new Set(own.map((season) => season.id)));
      if (picks.length > 0) returnable.push({ seriesId, picks });
    }
    if (returnable.length === 0) return found;
    const ids = returnable.flatMap(({ picks }) => picks.map((pick) => pick.season.id));
    const awaiting = new Set(await this.deps.seasons.listAwaitingIds(ids, today));
    for (const { seriesId, picks } of returnable) {
      const waiting = picks.filter((pick) => awaiting.has(pick.season.id));
      if (waiting.length > 0) found.push({ seriesId, picks: waiting });
    }
    return found;
  }
}
