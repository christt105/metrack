import {
  emptyMovie,
  emptySeason,
  emptySeries,
  emptyVideogame,
} from '../server/src/media/emptyEntities.js';
import type { Repositories } from '../server/src/storage/repositories/Repositories.js';
import type { UserScope } from '../server/src/users/UserScope.js';
import { FAKE_SERIES_TMDB_ID } from '../server/src/providers/fakeTmdbFixtures.js';
import { NO_SETTINGS } from '../server/src/users/NO_SETTINGS.js';
import { OWNER_ID } from '../server/src/users/OWNER_ID.js';
import {
  EDIT_MOVIE,
  EPISODE_ROWS_SERIES,
  EPISODE_ROWS_USER,
  FOLLOWED_SERIES,
  FRIEND_SERIES,
  GAME,
  NEXT_EPISODE,
  ORDERED_REVIEW,
  ORDERED_SERIES,
  OWNER_NAME,
  PUBLIC_HANDLE,
  PUBLIC_MOVIE,
  PUBLIC_REVIEW,
  writeUser,
  communityViewer,
  friendViewer,
  shareViewer,
} from './fixtures.js';

const FRIEND_SERIES_TMDB_ID = 987654401;
const PUBLIC_MOVIE_TMDB_ID = 987654402;

export async function seedLibrary(
  {
    movies,
    series,
    seasons,
    videogames,
    seasonEpisodes,
    episodeWatches,
    users,
    profiles,
    settings,
  }: Repositories,
  scope: UserScope,
  projects: string[],
): Promise<void> {
  const now = new Date().toISOString();

  if (!(await users.get(OWNER_ID))) {
    const owner = await users.create({ name: OWNER_NAME, email: null });
    if (owner.id !== OWNER_ID) throw new Error('Expected a fresh database for the browser tests');
    await users.setRole(owner.id, 'owner');
  }
  await users.completeWelcome(OWNER_ID, OWNER_NAME, now);
  await profiles.save(OWNER_ID, {
    ...(await profiles.get(OWNER_ID)),
    handle: PUBLIC_HANDLE,
    enabled: true,
  });
  await scope.run(OWNER_ID, async () => {
    await movies.create({
      ...emptyMovie(),
      tmdbId: PUBLIC_MOVIE_TMDB_ID,
      title: PUBLIC_MOVIE,
      runtime: 100,
      status: 'completed',
      startedAt: '2024-05-04',
      finishedAt: '2024-05-04',
      rating: 5,
      review: PUBLIC_REVIEW,
    });
    await movies.create({ ...emptyMovie(), title: EDIT_MOVIE });
    await videogames.create({ ...emptyVideogame(), title: GAME });

    const show = await series.create({ ...emptySeries(), title: FOLLOWED_SERIES, follow: true });
    await series.create({ ...emptySeries(), title: 'Noticias del bosque' });
    const season = await seasons.create({
      ...emptySeason(),
      seriesId: show.id,
      status: 'in_progress',
      startedAt: '2024-05-04',
      episodeCount: 2,
    });
    await seasonEpisodes.put({
      seasonId: season.id,
      source: 'jellyfin',
      fetchedAt: now,
      complete: true,
      episodes: [NEXT_EPISODE, 'La isla'].map((title, index) => ({
        number: index + 1,
        title,
        airDate: '2024-05-04',
        runtime: 40,
        tmdbId: null,
        overview: null,
        stillPath: null,
      })),
    });

    const shared = await series.create({
      ...emptySeries(),
      tmdbId: FRIEND_SERIES_TMDB_ID,
      title: FRIEND_SERIES,
    });
    const winter = await seasons.create({
      ...emptySeason(),
      seriesId: shared.id,
      status: 'in_progress',
      startedAt: '2024-05-04',
      episodeCount: 3,
      watchedCount: 2,
    });
    await seasonEpisodes.put({
      seasonId: winter.id,
      source: 'jellyfin',
      fetchedAt: now,
      complete: true,
      episodes: [1, 2, 3].map((number) => ({
        number,
        title: `Noche ${number}`,
        airDate: '2024-05-04',
        runtime: 40,
        tmdbId: number,
        overview: null,
        stillPath: null,
      })),
    });
    const day = now.slice(0, 10);
    const viewing = { startedAt: day, finishedAt: day };
    await episodeWatches.replace(
      OWNER_ID,
      shared.id,
      { '1': [viewing], '2': [viewing] },
      [],
      undefined,
      now,
    );
  });

  const rowsUser = await users.create({ name: EPISODE_ROWS_USER, email: null });
  await scope.run(rowsUser.id, async () => {
    const show = await series.create({ ...emptySeries(), title: EPISODE_ROWS_SERIES });
    const season = await seasons.create({
      ...emptySeason(),
      seriesId: show.id,
      status: 'in_progress',
      startedAt: '2024-05-04',
      episodeCount: 4,
      watchedCount: 1,
      skippedCount: 1,
    });
    await seasonEpisodes.put({
      seasonId: season.id,
      source: 'jellyfin',
      fetchedAt: now,
      complete: true,
      episodes: ['El puerto', 'La niebla', 'El ancla', 'La marea'].map((title, index) => ({
        number: index + 1,
        title,
        airDate: index === 3 ? '2099-05-04' : '2024-05-04',
        runtime: 40,
        tmdbId: null,
        overview: null,
        stillPath: null,
      })),
    });
    const viewing = { startedAt: '2024-05-04', finishedAt: '2024-05-04' };
    await episodeWatches.replace(rowsUser.id, show.id, { s1e1: [viewing] }, [], ['s1e2'], now);
  });

  for (const project of projects) {
    for (const retry of [0, 1]) {
      const sharing = await users.create({ name: shareViewer(project, retry), email: null });
      await users.completeWelcome(sharing.id, shareViewer(project, retry), now);
      const user = await users.create({ name: writeUser(project, retry), email: null });
      const viewer = await users.create({ name: communityViewer(project, retry), email: null });
      await settings.save(viewer.id, { ...NO_SETTINGS, jellyfinUser: 'community-viewer' });
      const follower = await users.create({ name: friendViewer(project, retry), email: null });
      await scope.run(follower.id, async () => {
        await movies.create({
          ...emptyMovie(),
          tmdbId: PUBLIC_MOVIE_TMDB_ID,
          title: PUBLIC_MOVIE,
          runtime: 100,
        });
        await series.create({
          ...emptySeries(),
          tmdbId: FRIEND_SERIES_TMDB_ID,
          title: FRIEND_SERIES,
        });
      });
      await scope.run(user.id, async () => {
        await movies.create({ ...emptyMovie(), title: EDIT_MOVIE });
        await videogames.create({ ...emptyVideogame(), title: GAME });
        const ordered = await series.create({
          ...emptySeries(),
          tmdbId: FAKE_SERIES_TMDB_ID,
          title: ORDERED_SERIES,
        });
        await seasons.create({
          ...emptySeason(),
          seriesId: ordered.id,
          tmdbSeasonNumber: 1,
          episodeCount: 24,
          rating: 5,
          review: ORDERED_REVIEW,
        });
      });
    }
  }
}
