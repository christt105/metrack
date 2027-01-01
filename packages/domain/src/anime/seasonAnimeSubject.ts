import type { Season } from '../Season.js';
import type { AnimeSubject } from './AnimeSubject.js';

/** A season inherits everything from its series and adds its own tags. */
export function seasonAnimeSubject(
  season: Pick<Season, 'tags'>,
  series: AnimeSubject | undefined,
): AnimeSubject {
  return {
    animeOverride: series?.animeOverride ?? null,
    tags: [...(series?.tags ?? []), ...season.tags],
    genres: series?.genres ?? [],
    originalLanguage: series?.originalLanguage ?? null,
  };
}
