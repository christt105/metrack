import { episodeKey } from '../episodeKey.js';
import type { Tracking } from '../Tracking.js';
import { seasonEpisodeViewings } from '../timeSpent/seasonEpisodeViewings.js';
import type { SeasonTimeInput } from '../timeSpent/SeasonTimeInput.js';
import { passesOf } from './passesOf.js';
import type { WrappedEpisodeViewing } from './WrappedEpisodeViewing.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedInput } from './WrappedInput.js';
import { bookItem, gameItem, movieItem, seasonItem } from './itemRefs.js';
import type { WrappedOptions } from './WrappedOptions.js';

function undated(items: readonly Tracking[]): number {
  return items.filter((item) => item.status === 'completed' && item.finishedAt === null).length;
}

/** Reads the dated passes and episode viewings of a library, leaving out what is pending review when `publicOnly` is set. */
export function collectWrappedFacts(
  input: WrappedInput,
  options: WrappedOptions = {},
): WrappedFacts {
  const shown = <T extends Tracking>(items: readonly T[]): T[] =>
    options.publicOnly ? items.filter((item) => !item.pendingReview) : [...items];
  const movies = shown(input.movies);
  const seasons = shown(input.seasons);
  const videogames = shown(input.videogames);
  const books = shown(input.books);
  const seriesById = new Map(input.series.map((series) => [series.id, series]));
  const catalogs = new Map(input.seasonEpisodes.map((catalog) => [catalog.seasonId, catalog]));
  const watches = new Map(input.episodeWatches.map((entry) => [entry.seriesId, entry]));
  const episodes: WrappedEpisodeViewing[] = [];
  const seasonTimes: SeasonTimeInput[] = [];
  for (const season of seasons) {
    const series = seriesById.get(season.seriesId);
    const catalog = catalogs.get(season.id);
    const watched = watches.get(season.seriesId);
    const airDates = new Map(
      (catalog?.episodes ?? []).map((episode) => [
        episodeKey(episode, season.number),
        episode.airDate,
      ]),
    );
    const timeInput: SeasonTimeInput = {
      episodes:
        catalog === undefined
          ? null
          : catalog.episodes.map((episode) => ({
              key: episodeKey(episode, season.number),
              runtime: episode.runtime,
            })),
      watches: watched?.watched ?? {},
      skipped: new Set(watched?.skipped ?? []),
      seriesRuntime: series?.episodeRuntime ?? null,
      watchedCount: season.watchedCount,
      finishedAt: season.finishedAt,
    };
    seasonTimes.push(timeInput);
    const item = seasonItem(season, series);
    for (const viewing of seasonEpisodeViewings(timeInput)) {
      if (viewing.date === null) continue;
      episodes.push({
        season,
        item,
        key: viewing.key,
        date: viewing.date,
        episodes: viewing.episodes,
        minutes: viewing.minutes,
        airDate: viewing.key === null ? null : (airDates.get(viewing.key) ?? null),
      });
    }
  }
  return {
    movies: movies.flatMap((movie) => passesOf(movie, movieItem(movie))),
    seasons: seasons.flatMap((season) =>
      passesOf(season, seasonItem(season, seriesById.get(season.seriesId))),
    ),
    episodes,
    games: videogames.flatMap((game) => passesOf(game, gameItem(game))),
    books: books.flatMap((book) => passesOf(book, bookItem(book))),
    seasonTimes,
    movieList: movies,
    videogames,
    bookList: books,
    seriesById,
    catalogs,
    playtime: input.playtime,
    undated: undated(movies) + undated(seasons) + undated(videogames) + undated(books),
  };
}
