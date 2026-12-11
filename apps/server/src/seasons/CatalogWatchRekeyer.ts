import { idEpisodeWatches, type Episode } from '@metrack/domain';
import type { EpisodeWatchRepository } from '../storage/repositories/EpisodeWatchRepository.js';
import type { RekeyedWatches } from '../storage/repositories/RekeyedWatches.js';
import type { SeasonCatalogBackfillRepository } from '../storage/repositories/SeasonCatalogBackfillRepository.js';
import type { RekeyableSeason } from './RekeyableSeason.js';

/**
 * Works out how the users' watches and skipped keys of a season stored under `s<season>e<episode>` move to the TMDB
 * ids of its new catalog, for every user with watches of the series whose ordering is the season's (the
 * `s<season>e<episode>` keys of a user on another episode ordering name other episodes and are left alone). Only the
 * rows that change are returned; writing them is up to the caller, together with the catalog.
 */
export class CatalogWatchRekeyer {
  constructor(
    private readonly store: Pick<SeasonCatalogBackfillRepository, 'listOrderingUsers'>,
    private readonly watches: Pick<EpisodeWatchRepository, 'listForSeries'>,
  ) {}

  async rekey(season: RekeyableSeason, episodes: readonly Episode[]): Promise<RekeyedWatches[]> {
    const moves = new Map<string, string>();
    for (const episode of episodes) {
      if (episode.tmdbId !== null) {
        moves.set(`s${season.number}e${episode.number}`, String(episode.tmdbId));
      }
    }
    const result: RekeyedWatches[] = [];
    const sameOrdering = new Set(
      await this.store.listOrderingUsers(season.seriesId, season.episodeGroup),
    );
    for (const row of await this.watches.listForSeries(season.seriesId)) {
      if (!sameOrdering.has(row.userId)) continue;
      const watched = idEpisodeWatches(episodes, season.number, row.watched);
      const skipped = [...new Set(row.skipped.map((key) => moves.get(key) ?? key))];
      const skippedMoved = row.skipped.some((key) => moves.has(key));
      if (watched === row.watched && !skippedMoved) continue;
      result.push({ userId: row.userId, seriesId: row.seriesId, watched, skipped });
    }
    return result;
  }
}
