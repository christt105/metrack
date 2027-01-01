import { vi } from 'vitest';
import type { ImportEpisode, ImportTitleMatch } from '@metrack/domain';
import { ApiRequestError } from '../src/api/ApiRequestError';
import type { ImportApi } from '../src/api/areas/ImportApi';

const movie = (id: number, title: string): ImportTitleMatch => ({
  ref: `movie:tmdb:${id}`,
  result: 'found',
  tmdbId: id,
  title,
  year: 2026,
  tvmazeId: null,
  tracked: false,
});

const MATCHES: Record<string, ImportTitleMatch> = {
  'movie:tmdb:900': movie(900, 'Paper Lantern'),
  'movie:tmdb:901': movie(901, 'Salt Road'),
};

const episodesOf = (seasonNumber: number, count: number): ImportEpisode[] =>
  Array.from({ length: count }, (_, index) => ({
    tmdbId: seasonNumber * 1000 + index,
    seasonNumber,
    number: index + 1,
    airDate: `2026-01-${String(index * 7 + seasonNumber).padStart(2, '0')}`,
    title: null,
  }));

const EPISODES = [...episodesOf(1, 3), ...episodesOf(2, 2)];

/** An invented library server: two movies and one series, 700, of two short seasons. */
export function fakeListyApi(): ImportApi {
  return {
    matchTitles: vi.fn(async (refs: readonly string[]) => ({
      titles: refs.map(
        (ref) =>
          MATCHES[ref] ?? {
            ...movie(0, ''),
            ref,
            result: 'not_found' as const,
            tmdbId: null,
            title: null,
          },
      ),
    })),
    series: vi.fn(async (tmdbId: number) => {
      if (tmdbId !== 700) throw new ApiRequestError('TMDB has no such series', 404, 'not_found');
      return {
        tmdbId,
        title: 'Harbour Lights',
        year: 2026,
        seasons: [1, 2],
        grouped: false,
        library: null,
      };
    }),
    episodes: vi.fn(async (_: number, seasons: readonly number[]) => ({
      episodes: EPISODES.filter((episode) => seasons.includes(episode.seasonNumber)),
      unread: [],
      large: [],
    })),
  } as unknown as ImportApi;
}
