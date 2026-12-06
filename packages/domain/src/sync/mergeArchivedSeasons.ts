import type { LibrarySeason } from './LibrarySeason.js';
import type { LibrarySeries } from './LibrarySeries.js';
import { withAlternateId } from './withAlternateId.js';

/**
 * The series with the archived seasons added. An archived season joins the series' season with its Jellyfin id or,
 * failing that, its number, and is added when there is none. An archived episode whose number that season already
 * has (the same episode added again under a new id) becomes an alternate id of it; any other one is added when its
 * runtime is known, so its playback is always held to the watched threshold.
 */
export function mergeArchivedSeasons(
  target: LibrarySeries,
  archived: readonly LibrarySeason[],
): LibrarySeries {
  const seasons = target.seasons.map((season) => ({ ...season, episodes: [...season.episodes] }));
  for (const season of archived) {
    let own =
      seasons.find((s) => s.jellyfinId === season.jellyfinId) ??
      seasons.find((s) => s.number === season.number);
    if (!own) {
      own = { ...season, episodes: [] };
      seasons.push(own);
    }
    for (const episode of season.episodes) {
      const at =
        episode.number === null
          ? -1
          : own.episodes.findIndex((other) => other.number === episode.number);
      const same = own.episodes[at];
      if (same) own.episodes[at] = withAlternateId(same, episode.jellyfinId);
      else if (episode.runtimeSeconds !== null) own.episodes.push(episode);
    }
  }
  return { ...target, seasons };
}
