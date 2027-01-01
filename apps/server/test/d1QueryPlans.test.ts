import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { imageRef } from '../src/images/imageRef.js';
import { emptyBook, emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { emptyMovieDateState } from '@metrack/domain';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createD1Backend } from './support/d1Backend.js';
import type { D1Harness } from './support/D1Harness.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import { methodsOf, trackCalls } from './support/trackCalls.js';
import type { RecordedStatement } from './support/RecordedStatement.js';

const backend = createD1Backend();

afterAll(() => backend.dispose());

async function exercise(owner: Repositories, friend: Repositories): Promise<void> {
  const hash = 'ab'.repeat(32);
  const created = await owner.users.create({ name: 'Third', email: null });
  await owner.users.get(created.id);
  await owner.users.list();
  await owner.users.setRole(created.id, 'trusted');
  await owner.users.findByEmail('third@example.com');
  await owner.users.findByGoogleSub('sub');
  await owner.users.linkGoogleSub(created.id, 'sub');
  await owner.users.setGoogleSub(created.id, null);
  await owner.users.googleSubOf(created.id);
  await owner.users.createdAtByUser();
  await owner.users.isWelcomed(created.id);
  await owner.users.rename(created.id, 'Third');
  await owner.users.completeWelcome(created.id, 'Third', 'now');
  const invite = await owner.invites.create({
    codeHash: 'code',
    maxUses: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2999-01-01T00:00:00.000Z',
  });
  await owner.invites.byCodeHash('code');
  await owner.invites.redeem({
    codeHash: 'code',
    name: 'Joiner',
    email: 'joiner@example.com',
    googleSub: 'joiner-sub',
    at: '2026-01-02T00:00:00.000Z',
  });
  await owner.invites.list();
  await owner.invites.revoke(invite.id, 'now');
  const settings = {
    jellyfinUser: 'j',
    mirrorDir: null,
    mirrorLinkPrefix: null,
    language: null,
    steamId: null,
    reviewAlerts: true,
    communityAlerts: true,
    commentAlerts: true,
    nextStaleAfterDays: 90,
  };
  await owner.settings.save(created.id, settings);
  await owner.settings.get(created.id);
  await owner.settings.list();
  const page = {
    handle: 'third',
    enabled: true,
    avatar: null,
    intro: null,
    description: null,
    about: null,
  };
  await owner.profiles.save(created.id, page);
  await owner.profiles.get(created.id);
  await owner.profiles.findByHandle('third');
  await owner.community.people(1);
  await owner.community.person(1, 'third');
  await owner.community.setFollowing(1, created.id, true, 'now');
  await owner.community.rows(1, null, '2026-01-01', '2026-01-02');
  await owner.community.rows(1, created.id, '2026-01-01', '2026-01-02');
  await owner.community.setFollowing(1, created.id, true, 'now', false);
  await owner.community.follows(1);
  await owner.community.activity(1);
  await owner.community.setFollowing(1, created.id, false, 'now');
  for (const source of ['movie', 'season', 'videogame', 'book', 'series'] as const) {
    await owner.community.datedEntries(1, source, ['2026-01-01'], 0, 10);
    for (const dryRun of [true, false]) {
      await owner.community.addMissing(
        1,
        source,
        [
          {
            kind: 'finished',
            collection: source,
            itemId: 1,
            day: '2026-01-01',
            episodeCount: 0,
            episodes: [],
            updatedAt: 'now',
            sourceId: 1,
            sourceVersion: 'stale',
          },
        ],
        dryRun,
      );
    }
  }
  await owner.community.prune('2026-01-01');
  await owner.communityPush.nextFeedback('2026-01-01');
  await owner.communityPush.nextActivity({
    oldest: '2026-01-01',
    settled: '2026-01-02',
    personBefore: '2026-01-02',
    userBefore: '2026-01-02',
    today: '2026-01-02',
  });
  for (const collection of ['movie', 'season', 'videogame', 'book', 'series'] as const) {
    const item = {
      commentId: 1,
      owner: { id: 1, name: 'Owner', handle: 'owner' },
      collection,
      itemId: 1,
      author: { id: created.id, name: 'Third' },
      body: 'Hi',
      emoji: null,
      createdAt: '2026-01-01',
    };
    await owner.communityPush.title({ ...item, kind: 'comment' });
    if (collection !== 'movie') continue;
    await owner.communityPush.claimFeedback(
      {
        userId: 1,
        language: 'es',
        threadMark: '',
        items: (['comment', 'reaction', 'thread'] as const).map((kind) => ({ ...item, kind })),
      },
      '2026-01-02',
    );
  }
  await owner.communityPush.claimActivity(
    {
      userId: 1,
      language: 'es',
      mark: '',
      followeeIds: [created.id],
      people: [],
      rows: [],
      titleCount: 1,
    },
    '2026-01-02',
  );
  for (const collection of ['movie', 'season', 'videogame', 'book', 'series'] as const) {
    const entry = { handle: 'third', collection, itemId: 1 };
    await owner.entryThreads.thread(1, entry);
    await owner.entryThreads.isVisible(entry);
    await owner.entryThreads.addComment(1, entry, 'Hi', 'b', 'a');
    await owner.entryThreads.setReaction(1, entry, 'heart', 'now');
    await owner.entryThreads.clearReaction(1, entry);
    const stored = {
      authorId: 1,
      ownerId: created.id,
      collection,
      itemId: 1,
      comment: {
        id: 1,
        author: { name: 'Owner', handle: null, avatar: null },
        body: 'Hi',
        createdAt: 'b',
        editedAt: null,
        own: true,
        removable: true,
      },
    };
    await owner.entryThreads.editComment(stored, 'Hello', 'c');
    await owner.entryThreads.deleteComment(1, stored);
  }
  await owner.entryThreads.comment(1, 1);
  await owner.entryThreads.commentsBy(1);
  await owner.entryThreads.reactionsBy(1);
  await owner.sessions.create({ id: 's', userId: 1, createdAt: 'a', expiresAt: 'b' });
  await owner.sessions.get('s');
  await owner.sessions.deleteExpired('c');
  await owner.sessions.delete('s');
  const token = await owner.apiTokens.create({
    userId: 1,
    name: 't',
    secretHash: 'h',
    scope: 'read',
    createdAt: 'a',
    expiresAt: null,
  });
  await owner.apiTokens.bySecretHash('h');
  await owner.apiTokens.listForUser(1);
  await owner.apiTokens.markUsed(token.id, 'now');
  await owner.apiTokens.delete(1, token.id);

  const movie = await owner.movies.create({ ...emptyMovie(), tmdbId: 1, title: 'M' });
  await friend.movies.create({ ...emptyMovie(), tmdbId: 1, title: 'M' });
  const handMovie = await owner.movies.create({ ...emptyMovie(), title: 'Hand' });
  await owner.movies.get(movie.id);
  await owner.movies.list();
  await owner.movies.listFollowed();
  await owner.movies.findByTmdbId(1);
  await owner.movies.findByTmdbIds([1, 2]);
  await owner.movies.update(
    movie.id,
    { rating: 5 },
    {
      recordActivity: () => ({ updatedAt: 'now', changes: [] }),
    },
  );
  await expect(owner.movies.update(movie.id, { originalTitle: 'x' })).rejects.toThrow();
  await owner.movies.pinCatalogValues(movie.id, { title: 'N' });
  await owner.movies.updateCatalog(movie.id, { title: 'N' }, { expected: movie });
  await owner.movies.override(movie.id, { title: 'O' });
  await owner.movies.overriddenFields(movie.id);
  await owner.movies.clearOverride(movie.id, 'title');
  await owner.metadataStates.markFetched('movie', movie.id, 'now');
  await owner.metadataStates.markFetched('movie', movie.id, 'now', 'hash');
  await owner.metadataStates.get('movie', movie.id);
  await owner.metadataStates.unfetched('movie');
  await owner.movies.getMany([movie.id, handMovie.id]);
  await owner.movies.findBySlugs(['dune']);

  const series = await owner.series.create({ ...emptySeries(), tmdbId: 2, tvdbId: 3, title: 'S' });
  await owner.series.findByTmdbId(2);
  await owner.series.findByTmdbIds([2, 3]);
  await owner.series.findByTvdbId(3);
  await owner.series.listFollowed();
  await owner.series.listNextMarks();
  await owner.series.setNextHidden(series.id, null);
  await owner.series.setNextPinned(series.id, null);
  await owner.series.list();
  const season = await owner.seasons.create({ ...emptySeason(), seriesId: series.id });
  await owner.seasons.listSeriesIds();
  await owner.seasons.listBySeries(series.id);
  await owner.seasons.listAwaitingIds([season.id], '2026-03-05');
  await owner.seasons.listByOrdering(series.id, null);
  await owner.seasons.listOrderingsInUse(series.id);
  await owner.seasons.deleteUnusedOrderings(5);
  await owner.seasons.listOtherOrderingNotices(series.id);
  await owner.seasons.listAllOrderings();
  await owner.seasons.get(season.id);
  await owner.seasons.getMany([season.id]);
  await owner.seasons.findBySlugs(['show-s1']);
  await owner.seasons.list();
  await owner.seasonEpisodes.put({
    seasonId: season.id,
    episodes: [],
    source: 'tmdb',
    fetchedAt: 'now',
    complete: true,
  });
  await owner.seasonEpisodes.get(season.id);
  await owner.seasonEpisodes.listForSeries(series.id);
  await owner.seasonEpisodes.listForUser(1);
  await owner.seasonCatalogBackfill.listCandidates(2, '2000-01-01');
  await owner.seasonCatalogBackfill.listOrderingUsers(series.id, null);
  await owner.seasonCatalogBackfill.markAttempted(season.id, 'now');
  await owner.seasonCatalogBackfill.store(
    { seasonId: season.id, episodes: [], source: 'tmdb', fetchedAt: 'now', complete: true },
    [{ userId: 1, seriesId: series.id, watched: {}, skipped: [] }],
    2,
  );
  await owner.catalogRefresh.listDue('2000-01-01', 5);
  await owner.catalogRefresh.listSeasons(series.id);
  await owner.catalogRefresh.markChecked(series.id, 'now', 'later', {
    seasonNumber: 1,
    episodeNumber: 2,
    airDate: '2027-01-01',
    name: null,
  });
  await owner.titleDetails.listMissing(5);
  await owner.titleDetails.set('movie', 1, { runtime: 100, originalLanguage: 'ja' });
  await owner.seasonFiller.replaceForOrdering(series.id, null, [
    { seasonId: season.id, slug: 'show', categories: { '1': 'filler' } },
  ]);
  await owner.seasonFiller.get(season.id);
  await owner.seasons.listCompletedEntries(season.id);
  await owner.seasons.reopenEntries(season.id, [1]);
  await owner.episodeWatches.set(series.id, { '1': [] }, [
    {
      seasonId: season.id,
      watchedCount: 1,
      skippedCount: 0,
      completes: false,
      tracking: {
        status: 'in_progress',
        startedAt: null,
        finishedAt: null,
        rewatches: [],
        wantsRewatch: false,
      },
    },
  ]);
  for (const collection of ['movie', 'videogame', 'book'] as const) {
    await owner.friendProgress.entries(1, collection, 1);
  }
  await owner.friendProgress.series(1, 'series', series.id);
  await owner.friendProgress.series(1, 'season', season.id);
  await owner.friendProgress.current(1);
  await owner.friendProgress.catalogs([season.id]);
  await owner.friendProgress.watches(
    [{ userId: 1, seriesId: series.id, seasonId: season.id, dated: true }],
    { [season.id]: ['1'] },
  );
  await owner.friendProgress.viewed([
    {
      userId: 1,
      seriesId: series.id,
      seasonId: season.id,
      seasonNumber: 1,
      listed: true,
      dated: true,
      wholeSeries: true,
    },
  ]);
  await owner.episodeWatches.get(series.id);
  await owner.episodeWatches.getEntry(series.id);
  await owner.episodeWatches.setUnmatched(series.id, []);
  await owner.episodeWatches.getSkipped(series.id);
  await owner.episodeWatches.list();
  await owner.episodeWatches.listForSeries(series.id);
  await owner.episodeWatches.replace(1, series.id, {}, [], ['1']);

  const game = await owner.videogames.create({ ...emptyBookLike(), igdbId: 4 });
  await owner.gameArtwork.markPending(game.id);
  await owner.gameArtwork.listPending(5);
  await owner.gameArtwork.listPending(5, 1);
  await owner.gameArtwork.countPending();
  await owner.gameArtwork.countPending(1);
  await owner.gameArtwork.complete(game.id, { cover: null, banner: null, steamGridDbId: null });
  await owner.videogames.findByIgdbId(4);
  await owner.videogames.findBySteamAppId('7');
  await owner.videogames.listCatalogSteamGames();
  await owner.videogames.listDlcs(4);
  await owner.videogames.listUnlinkedDlcsOf(game.id, 4);
  await owner.videogames.shareParent(game.id, game.id);
  await owner.videogames.inheritParent(game.id);
  await owner.videogames.linkDlcs(game.id, 4);
  await owner.videogames.list();
  await owner.steamLibrary.apply(
    1,
    [
      {
        videogameId: game.id,
        minutes: 5,
        lastPlayedAt: null,
        entry: true,
        snapshot: true,
        day: false,
      },
    ],
    '2026-12-01T00:00:00.000Z',
  );
  await owner.steamLibrary.snapshots(1);
  await owner.steamLibrary.playtimeDays(1);
  await owner.steamLibrary.monthSnapshots(1, '2026-12');
  await owner.steamLibrary.gameSnapshots(1, game.id);
  await owner.steamLibrary.achievementsBacklog('2026-12-01T00:00:00.000Z', 5);
  await owner.steamLibrary.dueUsers('2026-12-01T00:00:00.000Z', 1);
  await owner.steamLibrary.markRefreshed(1, '2026-12-01T00:00:00.000Z');
  const book = await owner.books.create({ ...emptyBook(), openLibraryId: 'OL1M', isbn: '1' });
  await owner.books.findByOpenLibraryId('OL1M');
  await owner.books.findByIsbn('1');
  await owner.books.list();
  await owner.timeEntries.add('book', book.id, '2026-01-01', 30);
  await owner.timeEntries.add('videogame', game.id, '2026-01-01', 30);
  const [entry] = await owner.timeEntries.listFor('book', book.id);
  await owner.timeEntries.update({ ...entry!, date: '2026-01-02' });
  await owner.timeEntries.list();
  await owner.timeEntries.delete(entry!);
  await owner.timeEntries.setUndated('videogame', game.id, 15);

  const item = await owner.unlinked.create({
    mediaType: 'movie',
    title: 'U',
    year: null,
    source: 's',
    sourceRef: 'r',
    createdAt: 'now',
  });
  await owner.unlinked.findBySourceRef('s', 'r');
  await owner.unlinked.get(item.id);
  await owner.unlinked.list();
  await owner.unlinked.update(item.id, { title: 'V' });
  await owner.unlinked.delete(item.id);
  await owner.releaseAlerts.record({
    subjectType: 'movie',
    subjectId: movie.id,
    kind: 'releases_today',
    title: 't',
    message: 'm',
    sentAt: 'now',
  });
  await owner.releaseAlerts.keysFor('movie', movie.id);
  await owner.releaseAlerts.allKeys();
  await owner.releaseAlerts.list();
  await owner.movieDates.get(movie.id);
  await owner.movieDates.save(movie.id, emptyMovieDateState());
  await owner.releaseDateAlerts.record({
    subjectType: 'movie',
    subjectId: movie.id,
    kind: 'date_announced',
    releaseDate: '2027-06-18',
    title: 't',
    message: 'm',
    sentAt: 'now',
  });
  await owner.releaseDateAlerts.allKeys();

  await owner.pushSubscriptions.save({
    endpoint: 'https://push.example/a',
    p256dh: 'k',
    auth: 'a',
    userAgent: null,
    createdAt: 'now',
  });
  await owner.pushSubscriptions.list();
  await owner.pushSubscriptions.markSuccess(1, 'now');
  await owner.pushSubscriptions.userIds();
  await owner.pushSubscriptions.deleteByEndpoint('https://push.example/a');
  await owner.pushSubscriptions.delete(1);
  await owner.reviewReminders.schedule({ type: 'movie', id: 1 }, '2026-01-01T02:00:00.000Z');
  await owner.reviewReminders.nextDue('2026-01-01T03:00:00.000Z', 3);
  await owner.reviewReminders.clearDue(1, '2026-01-01T03:00:00.000Z');
  await owner.reviewReminders.cancel({ type: 'movie', id: 1 });

  await owner.images.insert({
    hash,
    ref: imageRef(hash),
    extension: 'png',
    mimeType: 'image/png',
    width: 1,
    height: 1,
    byteSize: 1,
    sourceUrl: 'https://x/a',
    createdAt: 'a',
  });
  await owner.images.get(hash);
  await owner.images.list();
  await owner.images.addSource('https://x/b', hash);
  await owner.images.listSources();
  await owner.images.findBySourceUrl('https://x/b');
  await owner.images.addOwner(hash, created.id, 'a');
  await owner.images.ownerIds(hash);
  await owner.images.ownedBy(created.id);
  await owner.images.usedBytes(created.id);
  await owner.images.orphans('z');
  await owner.images.isShownByCatalog(hash);
  await owner.images.usedByOthers('movie', 'cover', movie.id, created.id);
  await owner.images.isSharedWith(hash, created.id);
  await owner.images.referencedBy(created.id);
  await owner.images.delete(hash);

  const second = await owner.series.create({ ...emptySeries(), tmdbId: 9, title: 'T' });
  const secondSeason = await owner.seasons.create({ ...emptySeason(), seriesId: second.id });
  await owner.seasons.update(secondSeason.id, { rating: 3 });
  await owner.seasons.updateCatalog(secondSeason.id, { title: 'X' });
  await owner.seasons.override(secondSeason.id, { title: 'Y' });
  await owner.seasons.overriddenFields(secondSeason.id);
  await owner.seasons.clearOverride(secondSeason.id, 'title');
  await owner.metadataStates.markFetched('series', second.id, 'now');
  await owner.metadataStates.markFetched('series', second.id, 'now', 'hash');
  await owner.metadataStates.get('series', second.id);
  await owner.metadataStates.unfetched('series');
  await owner.series.getMany([series.id, second.id]);
  await owner.series.get(second.id);
  await owner.series.update(second.id, { note: 'n' });
  await owner.series.updateCatalog(second.id, { title: 'U' });
  await owner.series.override(second.id, { title: 'V' });
  await owner.series.overriddenFields(second.id);
  await owner.series.clearOverride(second.id, 'title');
  await owner.videogames.get(game.id);
  await owner.videogames.getMany([game.id]);
  await owner.videogames.update(game.id, { rating: 4 });
  await owner.videogames.updateCatalog(game.id, { title: 'U' });
  await owner.videogames.override(game.id, { title: 'V' });
  await owner.videogames.overriddenFields(game.id);
  await owner.videogames.clearOverride(game.id, 'title');
  await owner.books.get(book.id);
  await owner.books.getMany([book.id]);
  await owner.books.update(book.id, { rating: 4 });
  await owner.books.updateCatalog(book.id, { title: 'U' });
  await owner.books.override(book.id, { title: 'V' });
  await owner.books.overriddenFields(book.id);
  await owner.books.clearOverride(book.id, 'title');
  await owner.metadataStates.markFetched('videogame', game.id, 'now');
  await owner.metadataStates.get('videogame', game.id);
  await owner.metadataStates.markFetched('book', book.id, 'now');
  await owner.metadataStates.get('book', book.id);
  await owner.seasons.delete(secondSeason.id);
  const handBook = await owner.books.create({ ...emptyBook(), title: 'HandBook' });
  await owner.handAddedCatalog.delete('books', handBook.id);
  await owner.books.delete(book.id);
  await owner.series.delete(second.id);

  await owner.handAddedCatalog.listUnreferenced(1);
  await owner.handAddedCatalog.find('movies', handMovie.id);

  await owner.videogames.delete(game.id);
  await owner.series.delete(series.id);
  await owner.movies.delete(movie.id);

  await owner.accounts.requestDeletion(created.id, 'a');
  await owner.accounts.deletionRequestedAt(created.id);
  await owner.accounts.dueForDeletion('z');
  await owner.accounts.cancelDeletion(created.id);
  await owner.accounts.erase(created.id);
  await expect(owner.transactions.run(async () => 1)).rejects.toThrow(
    'no interactive transactions',
  );
}

function emptyBookLike() {
  return {
    igdbId: null,
    steamAppId: null,
    steamGridDbId: null,
    gameType: null,
    parentIgdbId: null,
    parentId: null,
    title: 'G',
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
    platforms: [],
    note: null,
    cover: null,
    banner: null,
    slug: null,
    tags: [],
    status: 'planned' as const,
    startedAt: null,
    finishedAt: null,
    rating: null,
    review: null,
    rewatches: [],
    pendingReview: false,
  };
}

/**
 * Statements that read a whole table on purpose: scheduled jobs, admin screens and image maintenance, none
 * of them on a request path. Everything else must search an index.
 */
const ACCEPTED_SCANS: { sql: RegExp; scan: RegExp; why: string }[] = [
  {
    sql: /^SELECT s\.id AS season_id, s\.series_id, s\.number/,
    scan: /^SCAN s/,
    why: 'season catalog backfill candidates, a tick job over the shared seasons',
  },
  {
    sql: /^SELECT sr\.id AS series_id, sr\.tmdb_id, EXISTS/,
    scan: /^SCAN sr/,
    why: 'the background catalog refresh picks the series due, one row per series, once per batch',
  },
  {
    sql: /^SELECT id, tmdb_id, runtime IS NULL AS runtime_missing FROM movie/,
    scan: /^SCAN movie USING INDEX idx_movie_missing_details/,
    why: 'the details backfill walks the partial index of the movies still missing one',
  },
  {
    sql: /^SELECT id, tmdb_id FROM series WHERE tmdb_id IS NOT NULL AND original_language IS NULL/,
    scan: /^SCAN series USING INDEX idx_series_missing_details/,
    why: 'the details backfill walks the partial index of the series still missing one',
  },
  {
    sql: /^SELECT id, igdb_id, steam_appid, cover, banner FROM videogame WHERE artwork_pending = 1 ORDER BY id LIMIT \?$/,
    scan: /^SCAN videogame USING INDEX videogame_artwork_pending/,
    why: 'the artwork backfill walks the partial index of the games still waiting for artwork',
  },
  {
    sql: /^SELECT COUNT\(\*\) AS n FROM videogame WHERE artwork_pending = 1$/,
    scan: /^SCAN videogame USING COVERING INDEX videogame_artwork_pending/,
    why: 'the pending artwork count walks the partial index of the games still waiting for artwork',
  },
  {
    sql: /^DELETE FROM season WHERE episode_group <> '' AND \(series_id, episode_group\) IN/,
    scan: /^SCAN s USING COVERING INDEX sqlite_autoindex_season_1/,
    why: 'the unused orderings cleanup looks at every season of an ordering other than the regular one, a few times an hour',
  },
  {
    sql: /^SELECT DISTINCT user_id FROM push_subscription ORDER BY user_id$/,
    scan: /^SCAN push_subscription USING COVERING INDEX push_subscription_user/,
    why: 'the release alerts list the users with a device by walking the covering index on the user',
  },
  {
    sql: /^SELECT s\.user_id FROM user_setting s JOIN user u/,
    scan: /^SCAN s/,
    why: 'the daily Steam refresh picks the users due, a handful of settings rows, once per tick',
  },
  {
    sql: /^SELECT e\.user_id, e\.videogame_id, v\.steam_appid, s\.steam_id, e\.achievements_unlocked, .* FROM videogame_entry e/,
    scan: /^SCAN e/,
    why: 'the Steam achievements backlog looks at every game entry once per idle tick, one query that reads the games table only',
  },
  {
    sql: /^SELECT id, created_at FROM user$/,
    scan: /^SCAN user/,
    why: 'the owner users panel lists every account',
  },
  {
    sql: /^SELECT \* FROM invite ORDER BY created_at DESC, id DESC$/,
    scan: /^SCAN invite/,
    why: 'the owner lists every invitation',
  },
  {
    sql: /^SELECT u\.invite_id, u\.user_id, u\.used_at, x\.name AS user_name FROM invite_use u LEFT JOIN user x ON x\.id = u\.user_id ORDER BY u\.id$/,
    scan: /^SCAN u/,
    why: 'the owner lists who used every invitation',
  },
  {
    sql: /^SELECT u\.id, u\.name, u\.handle, settings\.public_avatar AS avatar, .* ORDER BY u\.name COLLATE NOCASE, u\.id$/,
    scan: /^SCAN u USING INDEX user_handle$/,
    why: 'the community people list walks the handle index for profiles that can be shown',
  },
  {
    sql: /^WITH target AS MATERIALIZED/,
    scan: /^SCAN (target|\(subquery-1\))$/,
    why: 'the comments of an entry start from its one owner row and at most six reaction counts, not from a table',
  },
  {
    sql: /^WITH (friend|watching) AS MATERIALIZED/,
    scan: /^SCAN (friend|watching)$/,
    why: 'the progress of friends starts from the people or the series already picked, not from a table',
  },
  {
    sql: /^SELECT w\.user_id, w\.series_id, w\.skipped/,
    scan: /^SCAN (r|json_each)( EXISTS)? VIRTUAL TABLE/,
    why: 'the watched episodes of friends walk the requests and the keys of one season, not a table',
  },
  {
    sql: /^WITH request AS MATERIALIZED/,
    scan: /^SCAN (r|e|v|a|k|json_each|\(subquery-\d+\))( EXISTS)?( VIRTUAL TABLE.*)?$/,
    why: 'the series being watched walk the seasons asked for and the episodes of each, not a table',
  },
  {
    sql: /^SELECT s\.season_id, s\.source, \( SELECT json_array/,
    scan: /^SCAN (e|json_each) VIRTUAL TABLE/,
    why: 'the slim catalogs walk the seasons asked for and the episodes of each, not a table',
  },
  {
    sql: /^SELECT e\.season_id FROM season_entry e JOIN season_episodes c/,
    scan: /^SCAN (j|json_each)( EXISTS)? VIRTUAL TABLE/,
    why: 'the seasons awaiting episodes walk the season ids asked for and the episodes of each, not a table',
  },
  { sql: /^SELECT \* FROM user ORDER BY id$/, scan: /^SCAN user/, why: 'admin account list' },
  {
    sql: /^SELECT \* FROM user_setting ORDER BY user_id$/,
    scan: /^SCAN user_setting/,
    why: 'scheduled jobs over every user',
  },
  {
    sql: /^SELECT \* FROM image ORDER BY created_at, hash$/,
    scan: /^SCAN image/,
    why: 'image maintenance',
  },
  {
    sql: /^SELECT url, hash FROM image_source ORDER BY url$/,
    scan: /^SCAN image_source/,
    why: 'image maintenance',
  },
  {
    sql: /^(UPDATE|SELECT) .*json_extract\(overrides, '\$\.(cover|banner)'\)/,
    scan: /^SCAN \w+_entry$/,
    why: 'image deletion and orphan detection read the cover and banner overrides, which live in a JSON column no index covers',
  },
  {
    sql: /^SELECT review FROM \w+_entry WHERE instr/,
    scan: /^SCAN \w+_entry/,
    why: 'orphan detection',
  },
  {
    sql: /^SELECT public_(avatar AS ref|about AS review) FROM user_setting WHERE/,
    scan: /^SCAN user_setting/,
    why: 'orphan detection reads the public page avatar and about text of every user',
  },
  {
    sql: /^SELECT hash, (source_url, created_at FROM image|url FROM image_source|created_at FROM image_owner)$/,
    scan: /^SCAN image/,
    why: 'orphan detection',
  },
  {
    sql: /^SELECT id, title, owner_id FROM \w+ WHERE owner_id IS NOT NULL/,
    scan: /^SCAN \w+/,
    why: 'admin list of hand-added items; the optional owner filter keeps the planner from the owner_id index',
  },
  {
    sql: /json_each\(\?2\) [dr] WHERE/,
    scan: /^SCAN (d|r|json_each)( EXISTS)? VIRTUAL TABLE/,
    why: 'the community backfill walks the days or the page of rows it is given, not a table',
  },
  {
    sql: /^WITH recipient AS MATERIALIZED/,
    scan: /^SCAN (device|push_subscription USING COVERING INDEX push_subscription_user|r|due|shown)$/,
    why: 'the community notifications start from the users with a device and walk what they have pending',
  },
  {
    sql: /^WITH pair AS MATERIALIZED/,
    scan: /^SCAN (device|push_subscription USING COVERING INDEX push_subscription_user|pair|due|told|person|title|total|\(subquery-\d+\))$/,
    why: 'the community notifications start from the users with a device and sum up at most 200 pending rows',
  },
  {
    sql: /^UPDATE (comment|reaction|follow) SET notified_at = \?/,
    scan: /^SCAN json_each VIRTUAL TABLE/,
    why: 'the community marks walk the rows of the notification about to be sent',
  },
];

describe('D1 query plans', () => {
  let harness: D1Harness;
  let log: RecordedStatement[];

  beforeEach(async () => {
    harness = (await backend.open()) as D1Harness;
    log = [];
  });

  it('exercises every repository method and none searches without an index or a user filter', async () => {
    const recording = harness.recording(log);
    const friendUser = await harness
      .repositories(OWNER_SCOPE)
      .users.create({ name: 'F', email: null });
    const called = new Set<string>();
    const tracked = (repositories: Repositories): Repositories =>
      Object.fromEntries(
        Object.entries(repositories).map(([name, repository]) => [
          name,
          trackCalls(repository as object, called),
        ]),
      ) as unknown as Repositories;
    const plain = recording.repositories(OWNER_SCOPE);
    const owner = tracked(plain);
    const friend = recording.repositories(new FixedUserScope(friendUser.id));
    await exercise(owner, friend);
    const everyMethod = new Set(
      Object.values(plain).flatMap((repository) => methodsOf(repository as object)),
    );
    expect([...everyMethod].filter((method) => !called.has(method))).toEqual([]);

    const unique = new Map<string, RecordedStatement>();
    for (const entry of log) {
      const sql = entry.sql.replace(/\s+/g, ' ').trim();
      if (!sql.startsWith('PRAGMA')) unique.set(sql, { sql, params: entry.params });
    }
    expect(unique.size).toBeGreaterThan(80);

    const unexpected: string[] = [];
    const usedAcceptances = new Set<string>();
    for (const { sql, params } of unique.values()) {
      const plan = await harness.explain(sql, ...params);
      for (const line of plan.filter((detail) => /^SCAN (?!CONSTANT ROW)/.test(detail))) {
        const accepted = ACCEPTED_SCANS.find((a) => a.sql.test(sql) && a.scan.test(line));
        if (accepted) usedAcceptances.add(accepted.why + accepted.sql.source);
        else unexpected.push(`${line}  <=  ${sql}`);
      }
    }
    expect(unexpected).toEqual([]);
    expect(
      ACCEPTED_SCANS.filter((a) => !usedAcceptances.has(a.why + a.sql.source)).map(
        (a) => a.sql.source,
      ),
    ).toEqual([]);
  }, 60_000);
});
