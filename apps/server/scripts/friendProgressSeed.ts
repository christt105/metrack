import type { Episode } from '@metrack/domain';

const FRIENDS = [201, 202, 203, 204, 205];
const DAY = '2024-01-01';

interface SeedStatement {
  sql: string;
  params: (string | number)[];
}

function catalog(seasonId: number, count: number): Episode[] {
  return Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    title: `Episode ${index + 1}`,
    airDate: DAY,
    runtime: 24,
    tmdbId: seasonId * 10_000 + index,
    overview: 'A made-up synopsis that is about as long as the ones TMDB sends. '.repeat(4),
    stillPath: `/still${seasonId}-${index}.jpg`,
  }));
}

/**
 * Five friends of `viewer`, with public pages, who are all in the middle of the same three series: one of a single
 * season of 1,100 episodes, one of 1,100 episodes in 22 seasons and an ordinary one of three seasons of 24. The
 * first friend has 40 more series of three seasons in progress and 300 finished.
 */
export function friendProgressSeed(viewer: number): {
  statements: SeedStatement[];
  probes: { name: string; path: string }[];
} {
  const statements: SeedStatement[] = [];
  const add = (table: string, columns: string, ...values: unknown[]): void => {
    statements.push({
      sql: `INSERT INTO ${table} (${columns}) VALUES (${values.map(() => '?').join(', ')})`,
      params: values.map((value) =>
        typeof value === 'number' || typeof value === 'string' ? value : JSON.stringify(value),
      ),
    });
  };
  for (const id of FRIENDS) {
    add('user', 'id, name, created_at, handle', id, `Friend ${id}`, DAY, `friend-${id}`);
    add('user_setting', 'user_id, public_page', id, 1);
    add('follow', 'follower_id, followee_id, created_at', viewer, id, DAY);
    add('movie_entry', 'user_id, movie_id, status, rating', id, 1001, 'completed', 6);
  }
  let seasonId = 50_000;
  const series = (id: number, counts: number[], users: number[], finished = false): number => {
    const first = seasonId;
    add('series', 'id, title, first_air_date', id, `Series ${id}`, DAY);
    const seasons = counts.map((count, index) => {
      const season = { id: (seasonId += 1), count, episodes: catalog(seasonId, count) };
      add(
        'season',
        'id, series_id, number, first_air_date, episode_count',
        season.id,
        id,
        index + 1,
        DAY,
        count,
      );
      add(
        'season_episodes',
        'season_id, episodes, source, fetched_at',
        season.id,
        season.episodes,
        'tmdb',
        DAY,
      );
      return season;
    });
    users.forEach((user, position) => {
      const viewing = [{ startedAt: '2026-01-01', finishedAt: '2026-01-01' }];
      const left = finished ? 0 : 3 + position;
      const seen = seasons.map(({ episodes, count }, index) =>
        episodes.slice(0, index === seasons.length - 1 ? count - left : count),
      );
      add('series_entry', 'user_id, series_id', user, id);
      add(
        'series_episode_entry',
        'user_id, series_id, watched, last_activity_at',
        user,
        id,
        Object.fromEntries(seen.flat().map(({ tmdbId }) => [tmdbId, viewing])),
        new Date(Date.UTC(2026, 0, 1) + id * 60_000).toISOString(),
      );
      seasons.forEach((season, index) =>
        add(
          'season_entry',
          'user_id, season_id, status, watched_count',
          user,
          season.id,
          finished || index < seasons.length - 1 ? 'completed' : 'in_progress',
          seen[index]?.length ?? 0,
        ),
      );
    });
    return first + 1;
  };
  const [ana = 0] = FRIENDS;
  for (let id = 5100; id < 5400; id += 1) series(id, [2, 2, 2], [ana], true);
  for (let id = 5400; id < 5440; id += 1) series(id, [24, 24, 24], [ana]);
  const ordinary = series(5501, [24, 24, 24], FRIENDS);
  series(5502, Array<number>(22).fill(50), FRIENDS);
  series(5503, [1100], FRIENDS);
  const friends = (title: string) => `/api/community/titles/${title}/friends`;
  return {
    statements,
    probes: [
      { name: 'GET community friends series', path: friends('series/5501') },
      { name: 'GET community friends season', path: friends(`seasons/${ordinary}`) },
      { name: 'friends, 1,100 eps in 22 seasons', path: friends('series/5502') },
      { name: 'friends, 1,100 eps in 1 season', path: friends('series/5503') },
      { name: 'GET community friends movie', path: friends('movies/1001') },
      { name: 'GET community profile', path: `/api/community/users/friend-${ana}` },
    ],
  };
}
