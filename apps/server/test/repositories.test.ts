import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  transitionStatus,
  type Movie,
  type Season,
  type Series,
  type Tracking,
} from '@metrack/domain';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createBackends } from './support/backends.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import type { StorageHarness } from './support/StorageHarness.js';

const tracking: Tracking = {
  status: 'planned',
  startedAt: null,
  finishedAt: null,
  rating: null,
  review: null,
  rewatches: [],
  pendingReview: false,
};

const newSeries = (over: Partial<Omit<Series, 'id'>> = {}): Omit<Series, 'id'> => ({
  tmdbId: null,
  tvdbId: null,
  tmdbEpisodeGroup: null,
  jellyfinId: null,
  title: 'Series',
  originalTitle: null,
  firstAirDate: null,
  overview: null,
  genres: [],
  cast: [],
  follow: false,
  note: null,
  cover: null,
  banner: null,
  slug: null,
  tags: [],
  review: null,
  nextEpisode: null,
  nextEpisodeCheckedAt: null,
  episodeRuntime: null,
  ...over,
});

const newSeason = (
  seriesId: number,
  number: number,
  over: Partial<Omit<Season, 'id'>> = {},
): Omit<Season, 'id'> => ({
  seriesId,
  number,
  tmdbSeasonNumber: null,
  jellyfinId: null,
  title: null,
  overview: null,
  firstAirDate: null,
  episodeCount: null,
  watchedCount: 0,
  skippedCount: 0,
  wantsRewatch: false,
  cover: null,
  banner: null,
  slug: null,
  tags: [],
  ...tracking,
  ...over,
});

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

describe.each(backends)('$name repositories', (backend) => {
  let harness: StorageHarness;
  let repos: Repositories;

  beforeEach(async () => {
    harness = await backend.open();
    repos = harness.repositories(OWNER_SCOPE);
  });

  describe('MovieRepository', () => {
    const movie: Omit<Movie, 'id'> = {
      tmdbId: 965150,
      jellyfinId: null,
      title: 'Aftersun',
      originalTitle: 'Aftersun',
      releaseDate: '2022-10-21',
      overview: 'Vacations.',
      genres: ['Drama'],
      cast: ['Paul Mescal'],
      director: 'Charlotte Wells',
      runtime: null,
      follow: false,
      note: null,
      cover: 'cover.jpg',
      banner: null,
      slug: 'Aftersun (2022)',
      tags: ['drama'],
      ...tracking,
      status: 'completed',
      startedAt: '2026-03-15',
      finishedAt: '2026-03-15',
      rating: 6,
      review: 'Tough.',
      rewatches: [{ startedAt: null, finishedAt: '2026-08-01' }],
    };

    it('round-trips every field', async () => {
      const repo = repos.movies;
      const created = await repo.create(movie);
      expect(created).toEqual({ id: created.id, ...movie });
      expect(await repo.get(created.id)).toEqual(created);
    });

    it('updates with a patch, lists and deletes', async () => {
      const repo = repos.movies;
      const created = await repo.create(movie);
      const updated = await repo.update(created.id, { rating: 8, genres: ['Drama', 'Indie'] });
      expect(updated).toMatchObject({ rating: 8, genres: ['Drama', 'Indie'], title: 'Aftersun' });
      expect(await repo.list()).toHaveLength(1);
      expect(await repo.delete(created.id)).toBe(true);
      expect(await repo.get(created.id)).toBeUndefined();
      expect(await repo.delete(created.id)).toBe(false);
    });

    it('reads many ids at once, past the bound parameter limit, leaving out unknown ones', async () => {
      const ids: number[] = [];
      for (let i = 0; i < 95; i += 1) {
        ids.push((await repos.movies.create({ ...movie, tmdbId: 1000 + i, title: `M${i}` })).id);
      }
      const found = await repos.movies.getMany([999_999, ...[...ids].reverse()]);
      expect(found.map((entry) => entry.id)).toEqual(ids);
      expect(await repos.movies.getMany([])).toEqual([]);
    }, 60_000);

    it('lists the titles with a TMDB id that were never fetched', async () => {
      const fetched = await repos.movies.create({ ...movie, tmdbId: 1 });
      const unfetched = await repos.movies.create({ ...movie, tmdbId: 2, title: 'New' });
      await repos.movies.create({ ...movie, tmdbId: null, title: 'Hand' });
      await repos.metadataStates.markFetched('movie', fetched.id, '2026-11-13T00:00:00Z');
      expect(await repos.metadataStates.unfetched('movie')).toEqual([unfetched.id]);
      expect(await repos.metadataStates.unfetched('series')).toEqual([]);
    });

    it('rejects a duplicate tmdb_id and an out of range rating', async () => {
      const repo = repos.movies;
      await repo.create(movie);
      await expect(repo.create(movie)).rejects.toThrow();
      await expect(repo.create({ ...movie, tmdbId: 1, rating: 11 })).rejects.toThrow();
    });

    it('reserves cache columns with defaults', async () => {
      const repo = repos.movies;
      const { id } = await repo.create(movie);
      const rows = await harness.query(
        'SELECT c.fetched_at, c.metadata_hash, e.overrides FROM movie c JOIN movie_entry e ON e.movie_id = c.id WHERE c.id = ?',
        id,
      );
      expect(rows.map((row) => ({ ...row }))).toEqual([
        { fetched_at: null, metadata_hash: null, overrides: '{}' },
      ]);
    });
  });

  describe('videogames and books', () => {
    it('round-trips a videogame with its own ids', async () => {
      const repo = repos.videogames;
      const created = await repo.create({
        igdbId: 27719,
        steamAppId: '447150',
        steamGridDbId: 10875,
        title: 'Ape Out',
        releaseDate: '2019-02-28',
        overview: null,
        genres: ['Arcade'],
        developer: 'Gabe Cuzzillo',
        timeSpentMinutes: null,
        achievementsUnlocked: null,
        achievementsTotal: null,
        achievementsLastUnlockedAt: null,
        achievementsCheckedAt: null,
        platforms: ['PC'],
        note: null,
        cover: null,
        banner: null,
        slug: null,
        tags: ['rpg'],
        ...tracking,
      });
      expect(await repo.get(created.id)).toEqual(created);
      expect(created.steamAppId).toBe('447150');
    });

    it('round-trips a book', async () => {
      const repo = repos.books;
      const created = await repo.create({
        openLibraryId: 'OL1M',
        isbn: '9780000000002',
        title: 'Book',
        authors: ['A', 'B'],
        publisher: 'Pub',
        pageCount: 300,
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
      expect(await repo.get(created.id)).toEqual(created);
    });
  });

  describe('series and seasons', () => {
    it('stores the follow flag and filters followed series', async () => {
      const repo = repos.series;
      const a = await repo.create(newSeries({ title: 'A', tmdbId: 1 }));
      await repo.create(newSeries({ title: 'B', tmdbId: 2 }));
      expect(await repo.listFollowed()).toEqual([]);
      await repo.update(a.id, { follow: true });
      expect((await repo.listFollowed()).map((s) => s.title)).toEqual(['A']);
    });

    it('round-trips the next episode and clears it', async () => {
      const repo = repos.series;
      const created = await repo.create(newSeries({ tmdbId: 1 }));
      expect(created.nextEpisode).toBeNull();
      expect(created.nextEpisodeCheckedAt).toBeNull();
      const next = { seasonNumber: 2, episodeNumber: 5, airDate: '2026-12-01', name: null };
      await repo.updateCatalog(created.id, {
        nextEpisode: next,
        nextEpisodeCheckedAt: '2026-11-15T10:00:00.000Z',
      });
      expect(await repo.get(created.id)).toMatchObject({
        nextEpisode: next,
        nextEpisodeCheckedAt: '2026-11-15T10:00:00.000Z',
      });
      await repo.update(created.id, { follow: true, overview: 'Plot' });
      expect((await repo.listFollowed())[0]?.nextEpisode).toEqual(next);
      await repo.updateCatalog(created.id, { nextEpisode: { ...next, name: 'Five' } });
      expect((await repo.get(created.id))?.nextEpisode?.name).toBe('Five');
      await repo.updateCatalog(created.id, { nextEpisode: null });
      expect((await repo.get(created.id))?.nextEpisode).toBeNull();
    });

    it('stores the next episode with one statement and leaves the rest of the series alone', async () => {
      const repo = repos.series;
      const created = await repo.create(newSeries({ tmdbId: 1, title: 'Keep' }));
      const next = { seasonNumber: 2, episodeNumber: 5, airDate: '2026-12-01', name: 'Five' };
      await repo.setNextEpisode(created.id, next, '2026-11-15T10:00:00.000Z');
      expect(await repo.get(created.id)).toEqual({
        ...created,
        nextEpisode: next,
        nextEpisodeCheckedAt: '2026-11-15T10:00:00.000Z',
      });
      await repo.setNextEpisode(created.id, null, '2026-11-16T10:00:00.000Z');
      expect(await repo.get(created.id)).toMatchObject({
        nextEpisode: null,
        nextEpisodeCheckedAt: '2026-11-16T10:00:00.000Z',
      });
    });

    it('cascades season deletion with the series and keeps numbers unique per series', async () => {
      const series = repos.series;
      const seasons = repos.seasons;
      const s = await series.create(newSeries());
      await seasons.create(newSeason(s.id, 1));
      await expect(seasons.create(newSeason(s.id, 1))).rejects.toThrow();
      await series.delete(s.id);
      expect(await seasons.list()).toEqual([]);
    });

    it('tracks started_at and finished_at per season', async () => {
      const series = repos.series;
      const seasons = repos.seasons;
      const s = await series.create(newSeries());
      const one = await seasons.create(newSeason(s.id, 1));
      const two = await seasons.create(newSeason(s.id, 2));
      const done = transitionStatus(
        transitionStatus(one, 'in_progress', '2026-01-01'),
        'completed',
        '2026-01-20',
      );
      await seasons.update(one.id, done);
      expect(await seasons.get(one.id)).toMatchObject({
        startedAt: '2026-01-01',
        finishedAt: '2026-01-20',
      });
      expect(await seasons.get(two.id)).toMatchObject({ startedAt: null, finishedAt: null });
    });

    it('a one season series is a series with one season', async () => {
      const series = repos.series;
      const seasons = repos.seasons;
      const s = await series.create(newSeries({ title: 'Abandonados', tmdbId: 324050 }));
      await seasons.create(newSeason(s.id, 1, { episodeCount: 4 }));
      expect(await seasons.listBySeries(s.id)).toHaveLength(1);
    });
  });

  describe('Dan Da Dan: TMDB one season of 24, Jellyfin two of 12', () => {
    it('stores the Jellyfin structure with the TMDB season number on the first one', async () => {
      const series = repos.series;
      const seasons = repos.seasons;
      const s = await series.create(newSeries({ title: 'Dan Da Dan', tmdbId: 240411, tvdbId: 1 }));
      await seasons.create(
        newSeason(s.id, 1, { tmdbSeasonNumber: 1, firstAirDate: '2024-10-04', episodeCount: 12 }),
      );
      await seasons.create(newSeason(s.id, 2, { firstAirDate: '2025-07-03', episodeCount: 12 }));
      expect((await seasons.listBySeries(s.id)).map((x) => [x.number, x.tmdbSeasonNumber])).toEqual(
        [
          [1, 1],
          [2, null],
        ],
      );
    });
  });

  describe('episode ordering', () => {
    it('copies the stored suggestion into each new series entry and reuses seasons in that group', async () => {
      const grouped = await repos.series.create(
        newSeries({ tmdbId: 123, tmdbEpisodeGroup: 'group' }),
      );
      expect(grouped.entryTmdbEpisodeGroup).toBe('group');
      const first = await repos.seasons.create(newSeason(grouped.id, 1, { episodeGroup: 'group' }));
      expect(first.episodeGroup).toBe('group');

      await harness.run("INSERT INTO user (id, name, created_at) VALUES (2, 'Other', 'now')");
      const other = harness.repositories(new FixedUserScope(2));
      const added = await other.series.create(newSeries({ tmdbId: 123 }));
      expect(added).toMatchObject({
        id: grouped.id,
        tmdbEpisodeGroup: 'group',
        entryTmdbEpisodeGroup: 'group',
      });
      expect(
        (await other.seasons.create(newSeason(added.id, 1, { episodeGroup: 'group' }))).id,
      ).toBe(first.id);
    });

    it('keeps the seasons and the entries of every user where they are when the suggestion changes', async () => {
      const grouped = await repos.series.create(
        newSeries({ tmdbId: 123, tmdbEpisodeGroup: 'group' }),
      );
      const first = await repos.seasons.create(newSeason(grouped.id, 1, { episodeGroup: 'group' }));
      await harness.run("INSERT INTO user (id, name, created_at) VALUES (2, 'Other', 'now')");
      const other = harness.repositories(new FixedUserScope(2));
      await other.series.create(newSeries({ tmdbId: 123 }));

      await repos.series.updateCatalog(grouped.id, { tmdbEpisodeGroup: 'new-group' });
      expect(await other.series.get(grouped.id)).toMatchObject({
        tmdbEpisodeGroup: 'new-group',
        entryTmdbEpisodeGroup: 'group',
      });
      expect(await repos.series.get(grouped.id)).toMatchObject({
        entryTmdbEpisodeGroup: 'group',
      });
      expect(await repos.seasons.get(first.id)).toMatchObject({ episodeGroup: 'group' });
      const second = await other.seasons.create(
        newSeason(grouped.id, 2, { episodeGroup: 'group' }),
      );
      await other.seasons.update(second.id, { number: 3 });
      expect(await other.seasons.get(second.id)).toMatchObject({
        number: 3,
        episodeGroup: 'group',
      });
    });

    it('puts a season without an explicit ordering in the regular seasons', async () => {
      const grouped = await repos.series.create(
        newSeries({ tmdbId: 123, tmdbEpisodeGroup: 'group' }),
      );
      expect((await repos.seasons.create(newSeason(grouped.id, 1))).episodeGroup).toBeNull();
    });

    it('maps regular seasons to null and distinguishes them from the same number in a group', async () => {
      const regular = await repos.series.create(newSeries({ tmdbId: 123 }));
      expect(regular.entryTmdbEpisodeGroup).toBeNull();
      const first = await repos.seasons.create(newSeason(regular.id, 1));
      expect(first.episodeGroup).toBeNull();
      const alternate = await repos.seasons.create(
        newSeason(regular.id, 1, { episodeGroup: 'group' }),
      );
      expect(alternate.id).not.toBe(first.id);
      expect(alternate.episodeGroup).toBe('group');
      await expect(repos.seasons.create(newSeason(regular.id, 1))).rejects.toThrow(
        /UNIQUE constraint failed/,
      );
    });
  });

  describe('reading seasons by ordering', () => {
    let seriesId: number;
    let second: Repositories;
    let seasonIds: { regular: number; arc: number };

    beforeEach(async () => {
      await harness.run("INSERT INTO user (id, name, created_at) VALUES (2, 'Other', 'now')");
      second = harness.repositories(new FixedUserScope(2));
      seriesId = (await repos.series.create(newSeries({ tmdbId: 123 }))).id;
      await second.series.create(newSeries({ tmdbId: 123 }));
      await second.series.update(seriesId, { entryTmdbEpisodeGroup: 'arcs' });
      const regular = await repos.seasons.create(
        newSeason(seriesId, 1, { title: 'Regular', rating: 7 }),
      );
      const arc = await second.seasons.create(
        newSeason(seriesId, 1, { episodeGroup: 'arcs', title: 'Arc', rating: 9 }),
      );
      await repos.seasons.create(newSeason(seriesId, 1, { episodeGroup: 'arcs', rating: 3 }));
      await second.seasons.create(newSeason(seriesId, 1, { rating: 2 }));
      seasonIds = { regular: regular.id, arc: arc.id };
    });

    it('lists to each user the seasons of their own ordering with their own entry', async () => {
      const mine = await repos.seasons.listBySeries(seriesId);
      expect(mine.map((s) => [s.id, s.episodeGroup, s.rating])).toEqual([
        [seasonIds.regular, null, 7],
      ]);
      const theirs = await second.seasons.listBySeries(seriesId);
      expect(theirs.map((s) => [s.id, s.episodeGroup, s.rating])).toEqual([
        [seasonIds.arc, 'arcs', 9],
      ]);
      expect((await repos.seasons.list()).map((s) => s.id)).toEqual([seasonIds.regular]);
      expect((await second.seasons.list()).map((s) => s.id)).toEqual([seasonIds.arc]);
      expect(await repos.seasons.listSeriesIds()).toEqual([seriesId]);
      expect(await second.seasons.listSeriesIds()).toEqual([seriesId]);
    });

    it('lists the entries of every ordering when asked to, each marked with its ordering', async () => {
      const all = await repos.seasons.listAllOrderings();
      expect(all.map((s) => [s.episodeGroup, s.rating]).sort()).toEqual([
        [null, 7],
        ['arcs', 3],
      ]);
    });

    it('lists the seasons of the user in one ordering, whichever one they follow', async () => {
      expect((await second.seasons.listByOrdering(seriesId, null)).map((s) => s.rating)).toEqual([
        2,
      ]);
      expect((await second.seasons.listByOrdering(seriesId, 'arcs')).map((s) => s.rating)).toEqual([
        9,
      ]);
      expect(await second.seasons.listByOrdering(seriesId, 'other')).toEqual([]);
    });

    it('lists the orderings some user follows plus the regular seasons first', async () => {
      expect(await repos.seasons.listOrderingsInUse(seriesId)).toEqual([null, 'arcs']);
      await second.series.update(seriesId, { entryTmdbEpisodeGroup: null });
      expect(await repos.seasons.listOrderingsInUse(seriesId)).toEqual([null]);
    });

    it('counts what the user wrote in the orderings they do not follow', async () => {
      expect(await repos.seasons.listOtherOrderingNotices(seriesId)).toEqual([
        { episodeGroup: 'arcs', ratings: 1, reviews: 0, tags: 0 },
      ]);
      await repos.seasons.update(seasonIds.regular, { review: 'text', tags: ['a', 'b'] });
      expect(await repos.seasons.listOtherOrderingNotices(seriesId)).toEqual([
        { episodeGroup: 'arcs', ratings: 1, reviews: 0, tags: 0 },
      ]);
      const arcs = await repos.seasons.listByOrdering(seriesId, 'arcs');
      await repos.seasons.update(arcs[0]!.id, { review: 'x', tags: ['t'] });
      expect(await repos.seasons.listOtherOrderingNotices(seriesId)).toEqual([
        { episodeGroup: 'arcs', ratings: 1, reviews: 1, tags: 1 },
      ]);
      expect(await second.seasons.listOtherOrderingNotices(seriesId)).toEqual([
        { episodeGroup: null, ratings: 1, reviews: 0, tags: 0 },
      ]);
    });

    it('falls back to the regular seasons, not to the suggestion, when the ordering of the user has no seasons', async () => {
      await repos.series.updateCatalog(seriesId, { tmdbEpisodeGroup: 'arcs' });
      await second.series.update(seriesId, { entryTmdbEpisodeGroup: 'missing' });
      const theirs = await second.seasons.listBySeries(seriesId);
      expect(theirs.map((s) => [s.episodeGroup, s.rating])).toEqual([[null, 2]]);
      expect((await second.seasons.list()).map((s) => s.episodeGroup)).toEqual([null]);
    });
  });

  describe('changing the suggested group of a series', () => {
    let seriesId: number;
    let second: Repositories;

    beforeEach(async () => {
      await harness.run("INSERT INTO user (id, name, created_at) VALUES (2, 'Other', 'now')");
      second = harness.repositories(new FixedUserScope(2));
      seriesId = (await repos.series.create(newSeries({ tmdbId: 123 }))).id;
      await second.series.create(newSeries({ tmdbId: 123 }));
      await repos.seasons.create(newSeason(seriesId, 1, { rating: 7 }));
      await second.seasons.create(newSeason(seriesId, 1, { rating: 2 }));
    });

    it('moves nobody and relabels no season when the catalog group changes', async () => {
      await repos.series.updateCatalog(seriesId, { tmdbEpisodeGroup: 'arcs' });
      expect(await repos.series.get(seriesId)).toMatchObject({
        tmdbEpisodeGroup: 'arcs',
        entryTmdbEpisodeGroup: null,
      });
      expect(await second.series.get(seriesId)).toMatchObject({ entryTmdbEpisodeGroup: null });
      expect(
        (await repos.seasons.listBySeries(seriesId)).map((s) => [s.episodeGroup, s.rating]),
      ).toEqual([[null, 7]]);
      expect((await second.seasons.listBySeries(seriesId)).map((s) => s.rating)).toEqual([2]);
    });

    it('moves only the user who changes their own ordering', async () => {
      await repos.series.update(seriesId, { entryTmdbEpisodeGroup: 'arcs' });
      expect(await repos.series.get(seriesId)).toMatchObject({
        tmdbEpisodeGroup: null,
        entryTmdbEpisodeGroup: 'arcs',
      });
      expect(await second.series.get(seriesId)).toMatchObject({ entryTmdbEpisodeGroup: null });
      expect((await second.seasons.listBySeries(seriesId)).map((s) => s.rating)).toEqual([2]);
    });
  });

  describe('UnlinkedTitleRepository', () => {
    it('collects titles without ids and removes them once resolved', async () => {
      const repo = repos.unlinked;
      const t = await repo.create({
        mediaType: 'series',
        title: 'Mystery Show',
        year: 2020,
        source: 'jellyfin',
        sourceRef: '/media/Series/Mystery Show',
        createdAt: '2026-10-24T10:00:00.000Z',
      });
      expect(await repo.list()).toEqual([t]);
      expect(await repo.delete(t.id)).toBe(true);
      expect(await repo.list()).toEqual([]);
    });

    it('rejects an unknown media type', async () => {
      const repo = repos.unlinked;
      await expect(
        repo.create({
          mediaType: 'podcast' as never,
          title: 'x',
          year: null,
          source: 's',
          sourceRef: null,
          createdAt: 'now',
        }),
      ).rejects.toThrow();
    });
  });
});
