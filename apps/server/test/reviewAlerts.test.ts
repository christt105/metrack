import type { MovieChange, SeasonChange, SeriesChange, SyncPlan } from '@metrack/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { emptyBook, emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { PendingReviewNotifier } from '../src/review-alerts/PendingReviewNotifier.js';
import { ReviewReminderJob } from '../src/review-alerts/ReviewReminderJob.js';
import { ReviewReminders } from '../src/review-alerts/ReviewReminders.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import type { UserSettingsRepository } from '../src/storage/repositories/UserSettingsRepository.js';
import { createSqliteRepositories } from '../src/storage/sqlite/createSqliteRepositories.js';
import { SyncApplier } from '../src/sync/SyncApplier.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { NO_SETTINGS } from '../src/users/NO_SETTINGS.js';
import { EMPTY_PLAN } from './support/connectorHarness.js';
import { openTestDatabase } from './support/openTestDatabase.js';
import { RecordingNotifier } from './support/RecordingNotifier.js';

const NOW = new Date('2026-12-08T10:00:00.000Z');
const HOUR_MS = 3_600_000;

let scope: AsyncUserScope;
let repositories: Repositories;
let notifiers: Map<number, RecordingNotifier>;
let errors: string[];

beforeEach(async () => {
  scope = new AsyncUserScope();
  repositories = createSqliteRepositories(openTestDatabase(), scope);
  await repositories.users.create({ name: 'Friend', email: null });
  notifiers = new Map();
  errors = [];
});

const as = <T>(userId: number, work: () => Promise<T>): Promise<T> => scope.run(userId, work);

function sentTo(userId: number): RecordingNotifier {
  let notifier = notifiers.get(userId);
  if (!notifier) {
    notifier = new RecordingNotifier();
    notifiers.set(userId, notifier);
  }
  return notifier;
}

function reviewNotifier(settings: UserSettingsRepository = repositories.settings) {
  const { movies, series, seasons, videogames, books } = repositories;
  return new PendingReviewNotifier({
    settings,
    titles: { movies, series, seasons, videogames, books },
    scope,
    notifierFor: sentTo,
    logger: { info: () => {}, error: (message) => void errors.push(message) },
  });
}

const movie = (title: string, pendingReview: boolean, cover: string | null = null) =>
  repositories.movies.create({ ...emptyMovie(), title, pendingReview, cover, status: 'completed' });

async function seasonOf(title: string, number: number, pendingReview: boolean) {
  const series = await repositories.series.create({
    ...emptySeries(),
    title,
    cover: '/api/images/a',
  });
  const season = await repositories.seasons.create({
    ...emptySeason(),
    seriesId: series.id,
    number,
    pendingReview,
  });
  return { series, season };
}

describe('SyncApplier pending review transitions', () => {
  const targets = () => ({
    movies: repositories.movies,
    series: repositories.series,
    seasons: repositories.seasons,
    unlinked: repositories.unlinked,
    episodeWatches: repositories.episodeWatches,
  });
  const movieChange = (movieId: number | null, title: string): MovieChange => ({
    action: movieId === null ? 'create' : 'complete',
    movieId,
    jellyfinId: `jf-${title}`,
    tmdbId: title.length * 100,
    title,
    year: null,
    startedAt: null,
    finishedAt: '2026-12-07',
    rewatches: [],
    missingRating: true,
  });
  const seasonChange = (seasonId: number | null, number: number, completes: boolean) =>
    ({
      seasonId,
      matchedBy: seasonId === null ? 'new' : 'jellyfin',
      jellyfinSeasonId: `jf-s${number}`,
      number,
      tmdbSeasonNumber: number,
      title: null,
      firstAirDate: null,
      episodeCount: 8,
      status: completes ? 'completed' : 'in_progress',
      startedAt: '2026-12-01',
      finishedAt: completes ? '2026-12-07' : null,
      completes,
      missingRating: completes,
    }) as SeasonChange;

  it('lists only the movies and seasons that were not pending review before the pass', async () => {
    const { pending, created } = await as(1, async () => {
      const fresh = await movie('Heat', false);
      const waiting = await movie('Dune', true);
      const { series, season: done } = await seasonOf('Lupin', 1, false);
      const ongoing = await repositories.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        number: 2,
        pendingReview: true,
      });
      const watching = await repositories.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        number: 3,
      });
      const plan: SyncPlan = {
        ...EMPTY_PLAN,
        movies: [
          movieChange(null, 'Alien'),
          movieChange(fresh.id, 'Heat'),
          movieChange(waiting.id, 'Dune'),
        ],
        series: [
          {
            seriesId: series.id,
            jellyfinId: 'jf-lupin',
            tmdbId: null,
            tvdbId: null,
            title: 'Lupin',
            seasons: [
              seasonChange(done.id, 1, true),
              seasonChange(ongoing.id, 2, true),
              seasonChange(watching.id, 3, false),
              seasonChange(null, 4, true),
              seasonChange(null, 5, false),
            ],
          } as SeriesChange,
        ],
      };
      const outcome = await new SyncApplier(repositories.transactions, targets()).apply(plan);
      return { ...outcome, ids: { fresh: fresh.id, done: done.id } };
    });
    const alien = created.find((ref) => ref.type === 'movie')!;
    const seasons = await as(1, () => repositories.seasons.list());
    const added = seasons.find((season) => season.number === 4)!;
    expect(pending).toEqual([
      { type: 'movie', id: alien.id },
      {
        type: 'movie',
        id: (await as(1, () => repositories.movies.list())).find((m) => m.title === 'Heat')!.id,
      },
      { type: 'season', id: seasons.find((season) => season.number === 1)!.id },
      { type: 'season', id: added.id },
    ]);
  });
});

describe('PendingReviewNotifier', () => {
  it('sends one notification per pending title that opens its review and offers to publish it', async () => {
    const { heat, season } = await as(1, async () => ({
      heat: await movie('Heat', true, 'https://image.tmdb.org/heat.jpg'),
      season: (await seasonOf('Lupin', 2, true)).season,
    }));
    const sent = await reviewNotifier().notify(1, [
      { type: 'movie', id: heat.id },
      { type: 'season', id: season.id },
    ]);
    expect(sent).toBe(2);
    expect(sentTo(1).sent).toEqual([
      {
        title: 'Por reseñar: Heat',
        message: 'Toca para ponerle nota y reseña.',
        options: {
          url: `/movies/${heat.id}/edit?focus=review`,
          tag: `review-movie-${heat.id}`,
          imageUrl: 'https://image.tmdb.org/heat.jpg',
          actions: [
            { action: 'publish', title: 'Publicar sin reseña', path: `/api/movies/${heat.id}` },
          ],
        },
      },
      {
        title: 'Por reseñar: Lupin, temporada 2',
        message: 'Toca para ponerle nota y reseña.',
        options: {
          url: `/seasons/${season.id}/edit?focus=review`,
          tag: `review-season-${season.id}`,
          imageUrl: '/api/images/a',
          actions: [
            {
              action: 'publish',
              title: 'Publicar sin reseña',
              path: `/api/seasons/${season.id}`,
            },
          ],
        },
      },
    ]);
  });

  it('writes in the language the user chose and leaves the image out without a cover', async () => {
    await repositories.settings.save(2, { ...NO_SETTINGS, language: 'en' });
    const book = await as(2, () =>
      repositories.books.create({ ...emptyBook(), title: 'Dune', pendingReview: true }),
    );
    await reviewNotifier().notify(2, [{ type: 'book', id: book.id }]);
    expect(sentTo(2).sent).toEqual([
      {
        title: 'To review: Dune',
        message: 'Tap to rate and review it.',
        options: {
          url: `/books/${book.id}/edit?focus=review`,
          tag: `review-book-${book.id}`,
          actions: [
            { action: 'publish', title: 'Publish without review', path: `/api/books/${book.id}` },
          ],
        },
      },
    ]);
    expect(notifiers.has(1)).toBe(false);
  });

  it('sends one per title up to three and a single summary that opens the library above that', async () => {
    const ids = await as(1, async () => {
      const created = [];
      for (const title of ['A', 'B', 'C', 'D']) created.push((await movie(title, true)).id);
      return created;
    });
    const subjects = ids.map((id) => ({ type: 'movie' as const, id }));
    expect(await reviewNotifier().notify(1, subjects.slice(0, 3))).toBe(3);
    expect(sentTo(1).sent).toHaveLength(3);
    sentTo(1).sent.length = 0;
    expect(await reviewNotifier().notify(1, subjects)).toBe(1);
    expect(sentTo(1).sent).toEqual([
      {
        title: '4 títulos por reseñar',
        message: 'Toca para verlos en la biblioteca.',
        options: { url: '/', tag: 'review-summary' },
      },
    ]);
  });

  it('notifies each title once and leaves out those no longer pending or gone', async () => {
    const ids = await as(1, async () => [
      (await movie('A', true)).id,
      (await movie('Done', false)).id,
    ]);
    const subjects = [...ids, ids[0]!, 999].map((id) => ({ type: 'movie' as const, id }));
    expect(await reviewNotifier().notify(1, subjects)).toBe(1);
    expect(sentTo(1).sent.map((n) => n.title)).toEqual(['Por reseñar: A']);
  });

  it('never reads the titles one by one for a summary, however many there are', async () => {
    const { movies, series, seasons, videogames, books } = repositories;
    const reads: string[] = [];
    const counted = <T extends { get: (id: number) => Promise<unknown> }>(
      name: string,
      repo: T,
    ): T =>
      ({
        ...repo,
        get: (id: number) => {
          reads.push(`${name} ${id}`);
          return repo.get(id);
        },
      }) as T;
    const notifier = new PendingReviewNotifier({
      settings: repositories.settings,
      titles: {
        movies: counted('movie', movies),
        series: counted('series', series),
        seasons: counted('season', seasons),
        videogames: counted('game', videogames),
        books: counted('book', books),
      },
      scope,
      notifierFor: sentTo,
      logger: { info: () => {}, error: (message) => void errors.push(message) },
    });
    const many = Array.from({ length: 70 }, (_, index) => ({
      type: index % 2 === 0 ? ('videogame' as const) : ('season' as const),
      id: index + 1,
    }));
    expect(await notifier.notify(1, many)).toBe(1);
    expect(await notifier.notify(1, many.slice(0, 2), 70)).toBe(1);
    expect(reads).toEqual([]);
    expect(sentTo(1).sent.map((n) => n.title)).toEqual([
      '70 títulos por reseñar',
      '70 títulos por reseñar',
    ]);
    await notifier.notify(1, many.slice(0, 3));
    expect(reads).toEqual(['game 1', 'season 2', 'game 3']);
  });

  it('sends nothing to a user who turned review notifications off', async () => {
    await repositories.settings.save(1, { ...NO_SETTINGS, reviewAlerts: false });
    const heat = await as(1, () => movie('Heat', true));
    expect(await reviewNotifier().notify(1, [{ type: 'movie', id: heat.id }])).toBe(0);
    expect(notifiers.size).toBe(0);
  });

  it('logs a failure instead of throwing', async () => {
    const failing = {
      get: async () => {
        throw new Error('D1 down');
      },
    } as unknown as UserSettingsRepository;
    expect(await reviewNotifier(failing).notify(1, [{ type: 'movie', id: 1 }])).toBe(0);
    expect(errors).toEqual(['review notification failed for user 1: D1 down']);
  });
});

describe('review reminders', () => {
  let now: Date;
  const reminders = () => new ReviewReminders(repositories.reviewReminders, logger(), () => now);
  const job = () => new ReviewReminderJob(repositories.reviewReminders, reviewNotifier());
  const logger = () => ({ info: () => {}, error: (message: string) => void errors.push(message) });
  const later = (hours: number) => new Date(NOW.getTime() + hours * HOUR_MS);

  beforeEach(() => {
    now = NOW;
  });

  it('reminds two hours after a title is marked, once, while it is still pending', async () => {
    const heat = await as(1, () => movie('Heat', true));
    await as(1, () => reminders().edited({ type: 'movie', id: heat.id }, false, true));
    expect(await job().run(later(1.9), 1)).toBe(0);
    expect(notifiers.size).toBe(0);
    expect(await job().run(later(2), 1)).toBe(1);
    expect(sentTo(1).sent.map((n) => n.options?.url)).toEqual([
      `/movies/${heat.id}/edit?focus=review`,
    ]);
    expect(await job().run(later(3), 1)).toBe(0);
    expect(await repositories.reviewReminders.nextDue(later(100).toISOString(), 3)).toBeUndefined();
  });

  it('drops the reminder when the title stops being pending, and skips one published meanwhile', async () => {
    const [heat, dune] = await as(1, async () => [
      await movie('Heat', true),
      await movie('Dune', true),
    ]);
    await as(1, async () => {
      await reminders().edited({ type: 'movie', id: heat!.id }, false, true);
      await reminders().edited({ type: 'movie', id: dune!.id }, false, true);
      await reminders().edited({ type: 'movie', id: heat!.id }, undefined, false);
      await repositories.movies.update(dune!.id, { pendingReview: false });
    });
    expect(await job().run(later(2), 1)).toBe(0);
    expect(notifiers.size).toBe(0);
    expect(await repositories.reviewReminders.nextDue(later(100).toISOString(), 3)).toBeUndefined();
  });

  it('schedules nothing when the title was already pending or its state before is unknown', async () => {
    await as(1, async () => {
      await reminders().edited({ type: 'movie', id: 1 }, true, true);
      await reminders().edited({ type: 'movie', id: 2 }, undefined, true);
    });
    expect(await repositories.reviewReminders.nextDue(later(100).toISOString(), 3)).toBeUndefined();
  });

  it('marking again moves the reminder instead of adding a second one', async () => {
    const heat = await as(1, () => movie('Heat', true));
    await as(1, () => reminders().edited({ type: 'movie', id: heat.id }, false, true));
    now = later(1);
    await as(1, () => reminders().edited({ type: 'movie', id: heat.id }, false, true));
    expect(await repositories.reviewReminders.nextDue(later(2).toISOString(), 3)).toBeUndefined();
    expect(await repositories.reviewReminders.nextDue(later(3).toISOString(), 3)).toEqual({
      userId: 1,
      total: 1,
      subjects: [{ type: 'movie', id: heat.id }],
    });
  });

  it('handles one user per run, the one due first, and leaves the others for the next run', async () => {
    const mine = await as(1, () => movie('Mine', true));
    const theirs = await as(2, () => movie('Theirs', true));
    await as(2, () => reminders().edited({ type: 'movie', id: theirs.id }, false, true));
    now = later(0.5);
    await as(1, () => reminders().edited({ type: 'movie', id: mine.id }, false, true));
    expect(await job().run(later(3), 1)).toBe(1);
    expect(sentTo(2).sent.map((n) => n.title)).toEqual(['Por reseñar: Theirs']);
    expect(notifiers.has(1)).toBe(false);
    expect(await job().run(later(3), 1)).toBe(1);
    expect(sentTo(1).sent.map((n) => n.title)).toEqual(['Por reseñar: Mine']);
  });

  it('sums up more than three due reminders of one user', async () => {
    await as(1, async () => {
      for (const title of ['A', 'B', 'C', 'D']) {
        const created = await movie(title, true);
        await reminders().edited({ type: 'movie', id: created.id }, false, true);
      }
    });
    expect(await job().run(later(2), 1)).toBe(1);
    expect(sentTo(1).sent.map((n) => n.title)).toEqual(['4 títulos por reseñar']);
  });

  it('counts every due reminder of the user in the summary, far beyond what it reads, and clears them all', async () => {
    await as(1, async () => {
      for (let index = 0; index < 70; index += 1) {
        await reminders().edited({ type: 'videogame', id: index + 1 }, false, true);
      }
    });
    const due = await repositories.reviewReminders.nextDue(later(2).toISOString(), 3);
    expect(due).toMatchObject({ userId: 1, total: 70 });
    expect(due?.subjects).toHaveLength(3);
    expect(await job().run(later(2), 1)).toBe(1);
    expect(sentTo(1).sent.map((n) => n.title)).toEqual(['70 títulos por reseñar']);
    expect(await repositories.reviewReminders.nextDue(later(100).toISOString(), 3)).toBeUndefined();
  });

  it('sends no reminder to a user who turned review notifications off, and still clears it', async () => {
    await repositories.settings.save(1, { ...NO_SETTINGS, reviewAlerts: false });
    const heat = await as(1, () => movie('Heat', true));
    await as(1, () => reminders().edited({ type: 'movie', id: heat.id }, false, true));
    expect(await job().run(later(2), 1)).toBe(0);
    expect(notifiers.size).toBe(0);
    expect(await repositories.reviewReminders.nextDue(later(100).toISOString(), 3)).toBeUndefined();
  });

  it('logs a failing reminder write without failing the edit', async () => {
    const broken = new ReviewReminders(
      {
        schedule: async () => {
          throw new Error('locked');
        },
      } as never,
      logger(),
      () => now,
    );
    await broken.edited({ type: 'season', id: 3 }, false, true);
    expect(errors).toEqual(['review reminder update failed for season 3: locked']);
  });
});
