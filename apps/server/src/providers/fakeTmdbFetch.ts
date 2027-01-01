import type { FetchFn } from '../http/FetchFn.js';
import {
  FAKE_ARC_TITLES,
  FAKE_EPISODE_GROUP_ID,
  FAKE_EPISODE_GROUP_NAME,
  FAKE_MOVIE_TITLE,
  FAKE_MOVIE_TMDB_ID,
  FAKE_SERIES_TMDB_ID,
} from './fakeTmdbFixtures.js';

const TMDB_PREFIX = '/3';

function episodes(season: number, from: number, to: number, airDate: string) {
  return Array.from({ length: to - from + 1 }, (_, index) => ({
    season_number: season,
    episode_number: from + index,
    air_date: index === 0 ? airDate : '2099-01-01',
    order: index,
  }));
}

function body(path: string): object | undefined {
  if (path === `${TMDB_PREFIX}/movie/${FAKE_MOVIE_TMDB_ID}`) {
    return { id: FAKE_MOVIE_TMDB_ID, title: FAKE_MOVIE_TITLE, release_date: '2020-01-01' };
  }
  if (path === `${TMDB_PREFIX}/tv/${FAKE_SERIES_TMDB_ID}`) {
    return {
      id: FAKE_SERIES_TMDB_ID,
      name: 'Caminos del bosque',
      number_of_seasons: 1,
      seasons: [
        { season_number: 1, name: 'Temporada 1', episode_count: 24, air_date: '2024-10-04' },
      ],
    };
  }
  if (path === `${TMDB_PREFIX}/tv/${FAKE_SERIES_TMDB_ID}/episode_groups`) {
    return {
      id: FAKE_SERIES_TMDB_ID,
      results: [
        {
          id: FAKE_EPISODE_GROUP_ID,
          name: FAKE_EPISODE_GROUP_NAME,
          type: 6,
          episode_count: 24,
          group_count: 2,
        },
      ],
    };
  }
  if (path === `${TMDB_PREFIX}/tv/episode_group/${FAKE_EPISODE_GROUP_ID}`) {
    return {
      id: FAKE_EPISODE_GROUP_ID,
      name: FAKE_EPISODE_GROUP_NAME,
      type: 6,
      groups: [
        {
          id: 'a1',
          name: FAKE_ARC_TITLES[0],
          order: 1,
          episodes: episodes(1, 1, 12, '2024-10-04'),
        },
        {
          id: 'a2',
          name: FAKE_ARC_TITLES[1],
          order: 2,
          episodes: episodes(1, 13, 24, '2025-07-03'),
        },
      ],
    };
  }
  return undefined;
}

/** A TMDB that knows one movie and one series with an episode group and answers everything else with 404, for the fake provider mode. */
export const fakeTmdbFetch: FetchFn = (input) => {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  const found = body(url.pathname);
  return Promise.resolve(
    found === undefined ? new Response('missing', { status: 404 }) : Response.json(found),
  );
};
