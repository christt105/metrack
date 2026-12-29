import { gzipSync } from 'node:zlib';
import { vi } from 'vitest';
import type {
  AnimeTable,
  ImportEpisode,
  ImportSeriesLibrary,
  ImportTitleMatch,
} from '@metrack/domain';
import type { ImportApi } from '../src/api/areas/ImportApi';

/** One `anime` element of an invented export, with every field the real one has. */
export function animeXml(fields: Record<string, string | number>): string {
  const all = {
    series_animedb_id: 1,
    series_title: 'Untitled',
    series_type: 'TV',
    series_episodes: 12,
    my_id: 0,
    my_watched_episodes: 12,
    my_start_date: '0000-00-00',
    my_finish_date: '0000-00-00',
    my_rated: '',
    my_score: 0,
    my_storage: '',
    my_storage_value: '0.00',
    my_status: 'Completed',
    my_comments: '',
    my_times_watched: 0,
    my_rewatch_value: '',
    my_priority: 'LOW',
    my_tags: '',
    my_rewatching: 0,
    my_rewatching_ep: 0,
    my_discuss: 1,
    my_sns: 'default',
    update_on_import: 0,
    ...fields,
  };
  const cdata = new Set(['series_title', 'my_comments', 'my_tags']);
  const body = Object.entries(all).map(([name, value]) =>
    cdata.has(name) ? `<${name}><![CDATA[${value}]]></${name}>` : `<${name}>${value}</${name}>`,
  );
  return `<anime>${body.join('\n')}</anime>`;
}

export const malXml = (...anime: string[]): string =>
  `<?xml version="1.0" encoding="UTF-8" ?>
<!-- An invented export -->
<myanimelist><myinfo><user_id>1</user_id><user_name>nobody</user_name><user_export_type>1</user_export_type></myinfo>
${anime.join('\n')}
</myanimelist>`;

export const gzipped = (text: string): Uint8Array<ArrayBuffer> => new Uint8Array(gzipSync(text));

/** Two halves of a season, a long one with absolute numbers, a film, a special and two titles the table lacks. */
export const MAL_XML = malXml(
  animeXml({
    series_animedb_id: 11,
    series_title: 'Clockwork Orchard',
    series_episodes: 2,
    my_watched_episodes: 2,
    my_score: 10,
    my_start_date: '2020-01-01',
    my_finish_date: '2020-02-01',
  }),
  animeXml({
    series_animedb_id: 12,
    series_title: 'Clockwork Orchard Part 2',
    series_episodes: 2,
    my_watched_episodes: 2,
    my_score: 7,
    my_start_date: '2021-00-00',
    my_finish_date: '2021-02-01',
    my_times_watched: 1,
  }),
  animeXml({
    series_animedb_id: 13,
    series_title: 'Endless Voyage',
    series_episodes: 5,
    my_watched_episodes: 4,
    my_status: 'On-Hold',
  }),
  animeXml({
    series_animedb_id: 14,
    series_title: 'Paper Moon Harbour',
    series_type: 'Movie',
    series_episodes: 1,
    my_watched_episodes: 1,
    my_score: 9,
    my_finish_date: '2022-03-04',
  }),
  animeXml({
    series_animedb_id: 15,
    series_title: 'Clockwork Orchard: Picnic',
    series_type: 'TV Special',
    series_episodes: 1,
    my_watched_episodes: 1,
  }),
  animeXml({
    series_animedb_id: 16,
    series_title: 'Tin Garden 2nd Season',
    series_episodes: 2,
    my_watched_episodes: 2,
  }),
  animeXml({ series_animedb_id: 17, series_title: 'Nobody Knows' }),
);

export const ANIME_TABLE: AnimeTable = {
  source: 'invented',
  license: 'none',
  date: '2026-01-01',
  movies: { 14: 700 },
  series: { 11: [500, 1], 12: [500, 1, 2], 13: [600], 15: [500, 0] },
};

const run = (id: number, ...lengths: number[]): ImportEpisode[] =>
  lengths.flatMap((length, i) =>
    Array.from({ length }, (_, n) => ({
      tmdbId: id * 100 + (i + 1) * 10 + n + 1,
      seasonNumber: i + 1,
      number: n + 1,
      airDate: '2010-01-01',
      title: null,
    })),
  );

export const MAL_EPISODES: Record<number, ImportEpisode[]> = {
  500: run(500, 4),
  600: run(600, 3, 2),
  800: run(800, 3, 2),
};
const NAMES: Record<number, string> = {
  500: 'Clockwork Orchard',
  600: 'The Endless Voyage',
  800: 'Tin Garden',
};

const found = (over: Partial<ImportTitleMatch>): ImportTitleMatch => ({
  ref: '',
  result: 'found',
  tmdbId: null,
  title: null,
  year: null,
  tvmazeId: null,
  tracked: false,
  ...over,
});

/** The import calls of the API over those titles. `library` is what the user has of a series, by TMDB id. */
export function fakeMalApi(library: Record<number, ImportSeriesLibrary> = {}) {
  return {
    matchTitles: vi.fn(async (refs: readonly string[]) => ({
      titles: refs.map((ref) =>
        ref === 'movie:tmdb:700'
          ? found({ ref, tmdbId: 700, title: 'Paper Moon Harbour', year: 2015 })
          : found({ ref, result: 'not_found' }),
      ),
    })),
    search: vi.fn(async (_kind: string, title: string) =>
      title === 'Tin Garden'
        ? found({ ref: title, tmdbId: 800, title })
        : found({ ref: title, result: 'not_found' }),
    ),
    series: vi.fn<ImportApi['series']>(async (tmdbId) => ({
      tmdbId,
      title: NAMES[tmdbId] ?? null,
      year: 2010,
      grouped: false,
      seasons: [...new Set((MAL_EPISODES[tmdbId] ?? []).map((e) => e.seasonNumber))],
      library: library[tmdbId] ?? null,
    })),
    seasonPart: vi.fn<ImportApi['seasonPart']>(async () => ({ episodes: [], next: null })),
    episodes: vi.fn<ImportApi['episodes']>(async (tmdbId, seasons) => ({
      episodes: (MAL_EPISODES[tmdbId] ?? []).filter((e) => seasons.includes(e.seasonNumber)),
      unread: [],
      large: [],
    })),
  };
}
