import { vi } from 'vitest';
import type { ImportEpisode, ImportSeriesLibrary, ImportTitleMatch } from '@metrack/domain';

/** An invented CornPop export: a series numbered another way, one TVmaze lacks, one unknown, and two movies. */
export const CORNPOP_FILE = {
  app: 'CornPop',
  schemaVersion: 1,
  exportedAt: '2026-06-01T10:00:00.000Z',
  shows: [
    {
      ref: 'show_tvmaze_9001',
      title: 'Lighthouse Diaries',
      favorite: true,
      totalEpisodes: 4,
      watched: {
        s2001e1: { watchedAt: '2024-01-01T20:00:00.000' },
        s2001e2: { watchedAt: '2024-01-02T20:00:00.000' },
        s2002e1: { watchedAt: '2024-02-03T20:00:00.000' },
        s2002e2: { watchedAt: '2024-02-04T20:00:00.000' },
      },
    },
    {
      ref: 'show_imdb_tt9000101',
      title: 'Paper Boats',
      totalEpisodes: 2,
      watched: { s1e1: { watchedAt: '2024-03-01T20:00:00.000' } },
    },
    {
      ref: 'show_tvmaze_9999',
      title: 'Nobody Knows',
      watched: { s1e1: { watchedAt: '2024-03-01T20:00:00.000' } },
    },
    { ref: 'show_tvmaze_9003', title: 'Never Started', watched: {} },
  ],
  movies: [
    {
      ref: 'movie_imdb_tt9000201',
      title: 'The Quiet Tide',
      year: '2019',
      status: 'completed',
      watchedAt: '2023-05-06T20:00:00.000',
    },
  ],
};

const match = (ref: string, over: Partial<ImportTitleMatch>): ImportTitleMatch => ({
  ref,
  result: 'found',
  tmdbId: null,
  title: null,
  year: null,
  tvmazeId: null,
  tracked: false,
  ...over,
});

export const IMPORT_MATCHES: Record<string, ImportTitleMatch> = {
  'series:tvmaze:9001': match('series:tvmaze:9001', {
    tmdbId: 500,
    title: 'Lighthouse Diaries',
    year: 2001,
    tvmazeId: 9001,
  }),
  'series:imdb:tt9000101': match('series:imdb:tt9000101', { tmdbId: 600, title: 'Paper Boats' }),
  'series:tvmaze:9999': match('series:tvmaze:9999', { result: 'not_found' }),
  'movie:imdb:tt9000201': match('movie:imdb:tt9000201', {
    tmdbId: 700,
    title: 'The Quiet Tide',
    year: 2019,
  }),
};

const episode = (
  tmdbId: number,
  seasonNumber: number,
  number: number,
  airDate: string,
): ImportEpisode => ({ tmdbId, seasonNumber, number, airDate, title: null });

const EPISODES: Record<number, ImportEpisode[]> = {
  500: [
    episode(501, 1, 1, '2001-01-01'),
    episode(502, 1, 2, '2001-01-08'),
    episode(503, 2, 1, '2002-01-01'),
  ],
  600: [episode(601, 1, 1, '2010-01-01'), episode(602, 1, 2, '2010-01-08')],
};

const SOURCE = [
  { season: 2001, number: 1, title: 'Arrival', airDate: '2001-01-01' },
  { season: 2001, number: 2, title: 'Fog', airDate: '2001-01-08' },
  { season: 2002, number: 1, title: 'Storm', airDate: '2002-01-01' },
  { season: 2002, number: 2, title: 'The Lost Reel', airDate: '2002-06-01' },
];

/** The import calls of the API over those titles. `library` is what the user has of a series, by TMDB id. */
export function fakeImportApi(library: Record<number, ImportSeriesLibrary> = {}) {
  return {
    matchTitles: vi.fn(async (refs: readonly string[]) => ({
      titles: refs.map((ref) => IMPORT_MATCHES[ref] ?? match(ref, { result: 'not_found' })),
    })),
    series: vi.fn(async (tmdbId: number) => ({
      tmdbId,
      title: null,
      year: null,
      grouped: false,
      seasons: [...new Set((EPISODES[tmdbId] ?? []).map((e) => e.seasonNumber))],
      library: library[tmdbId] ?? null,
    })),
    episodes: vi.fn(async (tmdbId: number, seasons: readonly number[]) => ({
      episodes: (EPISODES[tmdbId] ?? []).filter((e) => seasons.includes(e.seasonNumber)),
      unread: [] as number[],
      large: [] as number[],
    })),
    tvmazeEpisodes: vi.fn(async () => ({ episodes: SOURCE })),
  };
}
