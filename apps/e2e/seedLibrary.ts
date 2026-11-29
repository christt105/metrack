import { join } from 'node:path';
import {
  emptyMovie,
  emptySeason,
  emptySeries,
  emptyVideogame,
} from '../server/src/media/emptyEntities.js';
import { MigrationRunner } from '../server/src/storage/MigrationRunner.js';
import { migrations } from '../server/src/storage/migrations/index.js';
import { createSqliteRepositories } from '../server/src/storage/sqlite/createSqliteRepositories.js';
import { openDatabase } from '../server/src/storage/sqlite/openDatabase.js';
import { AsyncUserScope } from '../server/src/users/AsyncUserScope.js';
import { OWNER_ID } from '../server/src/users/OWNER_ID.js';
import {
  EDIT_MOVIE,
  FOLLOWED_SERIES,
  GAME,
  NEXT_EPISODE,
  OWNER_NAME,
  PUBLIC_HANDLE,
  PUBLIC_MOVIE,
  PUBLIC_REVIEW,
  writeUser,
} from './fixtures.js';

export async function seedLibrary(dataDir: string): Promise<void> {
  const db = openDatabase(join(dataDir, 'metrack.db'));
  try {
    const now = new Date().toISOString();
    new MigrationRunner(db, migrations).run();
    const scope = new AsyncUserScope();
    const { movies, series, seasons, videogames, seasonEpisodes, users, profiles } =
      createSqliteRepositories(db, scope);

    await users.completeWelcome(OWNER_ID, OWNER_NAME, now);
    await profiles.save(OWNER_ID, {
      ...(await profiles.get(OWNER_ID)),
      handle: PUBLIC_HANDLE,
      enabled: true,
    });
    await scope.run(OWNER_ID, async () => {
      await movies.create({
        ...emptyMovie(),
        title: PUBLIC_MOVIE,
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
    });

    for (const project of ['desktop', 'mobile']) {
      for (const retry of [0, 1]) {
        const user = await users.create({ name: writeUser(project, retry), email: null });
        await scope.run(user.id, () => movies.create({ ...emptyMovie(), title: EDIT_MOVIE }));
      }
    }
  } finally {
    db.close();
  }
}
