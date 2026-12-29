import type { AnimeTable } from '@metrack/domain';
import type { FribbEntry } from './FribbEntry';

type SeriesPlace = AnimeTable['series'][string];

function placeOf({ themoviedb_id, season, episode_offset }: FribbEntry): SeriesPlace | null {
  const tv = themoviedb_id?.tv;
  if (tv === undefined) return null;
  const number = season?.tmdb ?? (season?.tvdb === 0 ? 0 : undefined);
  if (number === undefined) return [tv];
  const offset = episode_offset?.tmdb ?? 0;
  if (offset < 0) return null;
  const onlyTvdbKnows = episode_offset?.tmdb === undefined && (episode_offset?.tvdb ?? 0) !== 0;
  if (number > 0 && onlyTvdbKnows && season?.tvdb === number) return null;
  return offset > 0 ? [tv, number, offset] : [tv, number];
}

function withoutShared<T>(places: ReadonlyMap<number, T>, isShared: (place: T) => boolean) {
  const claims = new Map<string, number>();
  for (const place of places.values()) {
    const key = JSON.stringify(place);
    claims.set(key, (claims.get(key) ?? 0) + 1);
  }
  return Object.fromEntries(
    [...places]
      .filter(([, place]) => !isShared(place) || claims.get(JSON.stringify(place)) === 1)
      .sort(([a], [b]) => a - b),
  );
}

/**
 * Cuts Fribb/anime-lists down to where each MyAnimeList id is on TMDB. An entry without one certain place is left
 * out, so the import looks for it by title: one that is several movies, one whose offset only TheTVDB has, and those
 * that share a movie or the start of the same season. Specials keep season 0, whoever shares it.
 */
export function reduceAnimeLists(
  entries: readonly FribbEntry[],
): Pick<AnimeTable, 'movies' | 'series'> {
  const movies = new Map<number, number>();
  const series = new Map<number, SeriesPlace>();
  for (const entry of entries) {
    if (entry.mal_id === undefined) continue;
    const [movie, ...others] = entry.themoviedb_id?.movie ?? [];
    if (movie !== undefined && others.length === 0) movies.set(entry.mal_id, movie);
    const place = placeOf(entry);
    if (place) series.set(entry.mal_id, place);
  }
  return {
    movies: withoutShared(movies, () => true),
    series: withoutShared(series, ([, season]) => season !== 0),
  };
}
