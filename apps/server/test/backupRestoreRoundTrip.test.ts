import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupService } from '../src/backup/BackupService.js';
import { createImageStore } from '../src/images/createImageStore.js';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { openDatabase } from '../src/storage/sqlite/openDatabase.js';
import { SqliteBookRepository } from '../src/storage/sqlite/SqliteBookRepository.js';
import { SqliteEpisodeWatchRepository } from '../src/storage/sqlite/SqliteEpisodeWatchRepository.js';
import { SqliteMovieRepository } from '../src/storage/sqlite/SqliteMovieRepository.js';
import { SqliteSeasonEpisodesRepository } from '../src/storage/sqlite/SqliteSeasonEpisodesRepository.js';
import { SqliteSeasonRepository } from '../src/storage/sqlite/SqliteSeasonRepository.js';
import { SqliteSeriesRepository } from '../src/storage/sqlite/SqliteSeriesRepository.js';
import { SqliteUnlinkedTitleRepository } from '../src/storage/sqlite/SqliteUnlinkedTitleRepository.js';
import { SqliteTimeEntryRepository } from '../src/storage/sqlite/SqliteTimeEntryRepository.js';
import { SqliteVideogameRepository } from '../src/storage/sqlite/SqliteVideogameRepository.js';
import { fakeFetch } from './support/fakeFetch.js';
import { solidImage } from './support/sampleImages.js';
import { OWNER_SCOPE } from './support/ownerScope.js';

const tracking = {
  status: 'planned' as const,
  startedAt: null,
  finishedAt: null,
  rating: null,
  review: null,
  rewatches: [],
  pendingReview: false,
};

let dir: string;
let db: DatabaseSync;

function dump(database: DatabaseSync): string {
  const tables = database
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all() as { name: string }[];
  return JSON.stringify(
    tables.map(({ name }) => [name, database.prepare(`SELECT * FROM "${name}"`).all()]),
  );
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'metrack-roundtrip-'));
  db = openDatabase(join(dir, 'metrack.db'));
  new MigrationRunner(db, migrations).run();
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('backup and restore of the whole data directory', () => {
  it('restores every table and the image store exactly', async () => {
    const imageStore = createImageStore(
      db,
      join(dir, 'images'),
      fakeFetch({ 'https://img.test/cover.png': await solidImage(20, 30) }).fetch,
    );
    const image = await imageStore.download('https://img.test/cover.png');

    const series = await new SqliteSeriesRepository(db, OWNER_SCOPE).create({
      tmdbId: 1,
      tvdbId: 2,
      tmdbEpisodeGroup: 'grouped',
      jellyfinId: null,
      title: 'Lupin',
      originalTitle: null,
      originalLanguage: null,
      animeOverride: null,
      firstAirDate: '2021-01-08',
      overview: null,
      genres: ['Crime'],
      cast: [],
      follow: true,
      note: null,
      cover: image.ref,
      banner: null,
      slug: null,
      tags: [],
      review: null,
      nextEpisode: null,
      nextEpisodeCheckedAt: null,
      episodeRuntime: null,
    });
    const season = await new SqliteSeasonRepository(db, OWNER_SCOPE).create({
      seriesId: series.id,
      episodeGroup: 'grouped',
      number: 1,
      tmdbSeasonNumber: 1,
      jellyfinId: null,
      title: null,
      overview: null,
      firstAirDate: null,
      episodeCount: 5,
      watchedCount: 0,
      skippedCount: 0,
      wantsRewatch: false,
      cover: null,
      banner: null,
      slug: null,
      tags: [],
      ...tracking,
    });
    expect(series.entryTmdbEpisodeGroup).toBe('grouped');
    expect(season.episodeGroup).toBe('grouped');
    await new SqliteSeriesRepository(db, OWNER_SCOPE).update(series.id, {
      entryTmdbEpisodeGroup: null,
    });
    await new SqliteSeasonEpisodesRepository(db).put({
      seasonId: season.id,
      episodes: [
        {
          number: 1,
          title: 'Pilot',
          airDate: '2026-01-01',
          runtime: 24,
          tmdbId: 11,
          overview: null,
          stillPath: '/still.jpg',
        },
      ],
      source: 'tmdb',
      fetchedAt: '2026-03-05T12:00:00.000Z',
      complete: false,
    });
    await new SqliteEpisodeWatchRepository(db, OWNER_SCOPE).set(
      series.id,
      {
        '11': [
          { startedAt: '2026-02-01', finishedAt: '2026-02-02', abandonedAt: '2026-02-10' },
          { startedAt: null, finishedAt: '2026-03-01' },
        ],
        s1e2: [],
      },
      [],
      ['s1e3'],
    );
    await new SqliteMovieRepository(db, OWNER_SCOPE).create({
      tmdbId: 10,
      jellyfinId: null,
      title: 'Aftersun',
      originalTitle: null,
      originalLanguage: null,
      animeOverride: null,
      releaseDate: null,
      overview: null,
      genres: [],
      cast: [],
      director: null,
      runtime: null,
      follow: false,
      note: null,
      cover: null,
      banner: null,
      slug: null,
      tags: ['drama'],
      ...tracking,
    });
    await new SqliteVideogameRepository(db, OWNER_SCOPE).create({
      igdbId: 1,
      steamAppId: '447150',
      steamGridDbId: null,
      gameType: null,
      parentIgdbId: null,
      parentId: null,
      title: 'Ape Out',
      releaseDate: null,
      overview: null,
      genres: [],
      developer: null,
      timeSpentMinutes: null,
      achievementsUnlocked: null,
      achievementsTotal: null,
      achievementsLastUnlockedAt: null,
      achievementsCheckedAt: null,
      lastPlayedAt: null,
      achievementUnlocks: null,
      platforms: ['PC'],
      note: null,
      cover: null,
      banner: null,
      slug: null,
      tags: [],
      ...tracking,
    });
    const book = await new SqliteBookRepository(db, OWNER_SCOPE).create({
      openLibraryId: 'OL1M',
      isbn: null,
      title: 'Book',
      authors: ['A'],
      publisher: null,
      pageCount: null,
      timeSpentMinutes: null,
      releaseDate: null,
      overview: null,
      genres: [],
      note: null,
      cover: null,
      slug: null,
      tags: [],
      ...tracking,
    });
    await new SqliteTimeEntryRepository(db, OWNER_SCOPE).add('book', book.id, '2026-02-01', 45);
    await new SqliteUnlinkedTitleRepository(db, OWNER_SCOPE).create({
      mediaType: 'series',
      title: 'Mystery',
      year: null,
      source: 'jellyfin',
      sourceRef: 'ref',
      createdAt: '2026-10-24T10:00:00.000Z',
    });

    const service = new BackupService(
      db,
      { dbPath: join(dir, 'metrack.db'), imagesDir: join(dir, 'images') },
      join(dir, 'backups'),
    );
    const before = dump(db);
    const imageFiles = readdirSync(join(dir, 'images')).sort();
    const imageBytes = readFileSync(join(dir, 'images', imageFiles[0]!));
    const backup = service.create();

    db.exec('DELETE FROM series; DELETE FROM movie; DELETE FROM image; DELETE FROM unlinked_title');
    rmSync(join(dir, 'images'), { recursive: true, force: true });
    db.close();
    const safetyDir = service.restore(backup.name);

    const restored = openDatabase(join(dir, 'metrack.db'));
    try {
      expect(dump(restored)).toBe(before);
      expect(await new SqliteSeriesRepository(restored, OWNER_SCOPE).get(series.id)).toMatchObject({
        tmdbEpisodeGroup: 'grouped',
        entryTmdbEpisodeGroup: null,
      });
      expect(await new SqliteSeasonRepository(restored, OWNER_SCOPE).get(season.id)).toMatchObject({
        episodeGroup: 'grouped',
      });
      expect(readdirSync(join(dir, 'images')).sort()).toEqual(imageFiles);
      expect(readFileSync(join(dir, 'images', imageFiles[0]!))).toEqual(imageBytes);
      expect(existsSync(join(dir, 'backups', backup.name, 'images'))).toBe(true);
      const saved = openDatabase(join(safetyDir, 'metrack.db'));
      try {
        expect(saved.prepare('SELECT COUNT(*) AS n FROM series').get()).toEqual({ n: 0 });
        expect(saved.prepare('SELECT COUNT(*) AS n FROM videogame').get()).toEqual({ n: 1 });
      } finally {
        saved.close();
      }
      expect(existsSync(join(safetyDir, 'images'))).toBe(false);
    } finally {
      restored.close();
    }
  });

  it('restores a pre-ordering backup and applies the ordering migration at startup', async () => {
    db.close();
    const legacyPath = join(dir, 'legacy.db');
    const legacy = openDatabase(legacyPath);
    new MigrationRunner(
      legacy,
      migrations.filter(({ version }) => version <= 40),
    ).run();
    legacy.exec(`
      INSERT INTO series (id, title) VALUES (21, 'Legacy');
      INSERT INTO series_entry (user_id, series_id) VALUES (1, 21);
      INSERT INTO season (id, series_id, number) VALUES (32, 21, 1);
      INSERT INTO season_entry (user_id, season_id, rating, review) VALUES (1, 32, 9, 'Legacy review');
    `);
    const paths = { dbPath: legacyPath, imagesDir: join(dir, 'images') };
    const service = new BackupService(legacy, paths, join(dir, 'backups'));
    const backup = service.create();
    legacy.exec('DELETE FROM season');
    legacy.close();

    service.restore(backup.name);

    const restored = openDatabase(legacyPath);
    try {
      new MigrationRunner(restored, migrations).run();
      expect(await new SqliteSeriesRepository(restored, OWNER_SCOPE).get(21)).toMatchObject({
        tmdbEpisodeGroup: null,
        entryTmdbEpisodeGroup: null,
      });
      expect(await new SqliteSeasonRepository(restored, OWNER_SCOPE).get(32)).toMatchObject({
        episodeGroup: null,
        rating: 9,
        review: 'Legacy review',
      });
    } finally {
      restored.close();
    }
  });
});
