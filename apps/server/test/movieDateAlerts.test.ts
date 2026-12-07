import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { HomeReleaseStore } from '../src/alerts/HomeReleaseStore.js';
import type { MovieRelease } from '../src/alerts/MovieRelease.js';
import { ReleaseWatcher } from '../src/alerts/ReleaseWatcher.js';
import { emptyMovie } from '../src/media/emptyEntities.js';
import { SqliteMovieDateRepository } from '../src/storage/sqlite/SqliteMovieDateRepository.js';
import { SqliteMovieRepository } from '../src/storage/sqlite/SqliteMovieRepository.js';
import { SqliteReleaseAlertRepository } from '../src/storage/sqlite/SqliteReleaseAlertRepository.js';
import { SqliteReleaseDateAlertRepository } from '../src/storage/sqlite/SqliteReleaseDateAlertRepository.js';
import { SqliteSeasonRepository } from '../src/storage/sqlite/SqliteSeasonRepository.js';
import { SqliteSeriesRepository } from '../src/storage/sqlite/SqliteSeriesRepository.js';
import { FakeReleaseSource } from './support/FakeReleaseSource.js';
import { openTestDatabase } from './support/openTestDatabase.js';
import { RecordingNotifier } from './support/RecordingNotifier.js';
import { OWNER_SCOPE } from './support/ownerScope.js';

const logger = { info: () => {}, error: () => {} };
const DAY_MS = 86_400_000;

function movieRelease(official: string | null, spain: string | null = null): MovieRelease {
  return {
    posterUrl: null,
    releaseDate: spain ?? official ?? '2027-06-16',
    officialDate: official,
    spainDate: spain,
    flatrateEs: false,
  };
}

describe('movie date alerts', () => {
  let db: DatabaseSync;
  let movies: SqliteMovieRepository;
  let dateAlerts: SqliteReleaseDateAlertRepository;
  let source: FakeReleaseSource;
  let notifier: RecordingNotifier;
  let clock: Date;
  let watcher: ReleaseWatcher;
  let movieId: number;

  const lookWith = async (release: MovieRelease): Promise<string[]> => {
    source.moviesById.set(83, release);
    clock = new Date(clock.getTime() + 2 * DAY_MS);
    const before = notifier.sent.length;
    await watcher.tick();
    return notifier.sent.slice(before).map((n) => n.message);
  };

  beforeEach(async () => {
    db = openTestDatabase();
    movies = new SqliteMovieRepository(db, OWNER_SCOPE);
    dateAlerts = new SqliteReleaseDateAlertRepository(db, OWNER_SCOPE);
    source = new FakeReleaseSource();
    notifier = new RecordingNotifier();
    clock = new Date('2026-12-07T09:00:00Z');
    watcher = new ReleaseWatcher({
      store: new HomeReleaseStore({
        movies,
        series: new SqliteSeriesRepository(db, OWNER_SCOPE),
        seasons: new SqliteSeasonRepository(db, OWNER_SCOPE),
        alerts: new SqliteReleaseAlertRepository(db, OWNER_SCOPE),
        movieDates: new SqliteMovieDateRepository(db),
        dateAlerts,
        now: () => clock,
      }),
      source,
      notifier,
      logger,
      timeZone: 'Europe/Madrid',
      notifyFromHour: 8,
      now: () => clock,
    });
    movieId = (await movies.create({ ...emptyMovie(), tmdbId: 83, title: 'Beyond', follow: true }))
      .id;
  });

  it('records the first look silently', async () => {
    expect(await lookWith(movieRelease('2027-06-18'))).toEqual([]);
    expect(await dateAlerts.allKeys()).toEqual([]);
    expect(await movies.get(movieId)).toMatchObject({
      officialReleaseDate: '2027-06-18',
      releaseDateEstimated: false,
    });
  });

  it('marks a movie with only a placeholder as estimated', async () => {
    await lookWith(movieRelease(null));
    expect(await movies.get(movieId)).toMatchObject({
      officialReleaseDate: null,
      releaseDateEstimated: true,
    });
  });

  it('announces the official date only after two consecutive looks', async () => {
    await lookWith(movieRelease(null));
    expect(await lookWith(movieRelease('2027-06-18'))).toEqual([]);
    expect(await lookWith(movieRelease('2027-06-18'))).toEqual([
      'Official release date: 2027-06-18',
    ]);
    expect(await lookWith(movieRelease('2027-06-18'))).toEqual([]);
  });

  it('does not announce a date that was seen once and withdrawn', async () => {
    await lookWith(movieRelease(null));
    await lookWith(movieRelease('2027-06-18'));
    await lookWith(movieRelease(null));
    expect(await lookWith(movieRelease('2027-06-18'))).toEqual([]);
  });

  it('alerts again every time a confirmed date moves', async () => {
    await lookWith(movieRelease('2027-06-18'));
    await lookWith(movieRelease('2027-07-02'));
    expect(await lookWith(movieRelease('2027-07-02'))).toEqual([
      'Release date changed to 2027-07-02',
    ]);
    await lookWith(movieRelease('2027-08-06'));
    expect(await lookWith(movieRelease('2027-08-06'))).toEqual([
      'Release date changed to 2027-08-06',
    ]);
    expect((await dateAlerts.allKeys()).map((k) => k.releaseDate)).toEqual([
      '2027-07-02',
      '2027-08-06',
    ]);
  });

  it('alerts when a Spanish date appears', async () => {
    await lookWith(movieRelease('2027-06-18'));
    await lookWith(movieRelease('2027-06-18', '2027-06-19'));
    expect(await lookWith(movieRelease('2027-06-18', '2027-06-19'))).toEqual([
      'Release date in Spain: 2027-06-19',
    ]);
  });

  it('keeps an undelivered alert pending and sends it on the retry', async () => {
    await lookWith(movieRelease(null));
    await lookWith(movieRelease('2027-06-18'));
    notifier.fails = () => true;
    await lookWith(movieRelease('2027-06-18'));
    expect(await dateAlerts.allKeys()).toEqual([]);
    notifier.fails = () => false;
    clock = new Date(clock.getTime() + DAY_MS);
    await watcher.tick();
    expect(await dateAlerts.allKeys()).toHaveLength(1);
  });

  it('never sends the day-before alert for a placeholder date', async () => {
    source.moviesById.set(83, { ...movieRelease(null), releaseDate: '2027-06-16' });
    clock = new Date('2027-06-15T09:00:00Z');
    await watcher.tick();
    expect(notifier.sent).toEqual([]);
  });
});
