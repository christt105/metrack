import type { ActivityCollection } from '@metrack/domain';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AccountDeletionService } from '../src/account/AccountDeletionService.js';
import { ActivityRecorder } from '../src/community/ActivityRecorder.js';
import { CommunityPushJob } from '../src/community/CommunityPushJob.js';
import { emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { SeasonEpisodesService } from '../src/seasons/SeasonEpisodesService.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { NO_SETTINGS } from '../src/users/NO_SETTINGS.js';
import { createBackends } from './support/backends.js';
import type { StorageHarness } from './support/StorageHarness.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const START = Date.parse('2026-12-21T10:00:00.000Z');
const [OWNER, ANA, LUIS, EVA] = [1, 2, 3, 4];

interface Sent {
  to: number;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  imageUrl?: string;
}

describe.each(createBackends())('$name community notifications', { timeout: 30_000 }, (backend) => {
  const scope = new AsyncUserScope();
  let db: StorageHarness;
  let repos: Repositories;
  let job: CommunityPushJob;
  let sent: Sent[];
  let clock: number;
  const now = () => new Date(clock);
  const at = (ms: number) => (clock = START + ms);
  const iso = () => now().toISOString();
  const run = async (max = 10) => {
    sent = [];
    const batch = await job.run(now(), max);
    expect(batch.processed).toBe(sent.length);
    return sent;
  };

  async function publish(id: number, handle: string, enabled = true): Promise<void> {
    await repos.profiles.save(id, { ...(await repos.profiles.get(id)), handle, enabled });
  }

  const device = (id: number) =>
    scope.run(id, () =>
      repos.pushSubscriptions.save({
        endpoint: `https://push.example/${id}`,
        p256dh: 'k',
        auth: 'a',
        userAgent: null,
        createdAt: iso(),
      }),
    );

  const follow = (user: number, target: number, notify?: boolean) =>
    repos.community.setFollowing(user, target, true, iso(), notify);

  const addMovie = (user: number, title: string, pendingReview = false) =>
    scope.run(
      user,
      async () =>
        (
          await repos.movies.create({
            ...emptyMovie(),
            title,
            status: 'completed',
            pendingReview,
            cover: 'https://image.tmdb.org/t/p/original/dune.jpg',
          })
        ).id,
    );

  async function finishMovie(user: number, title: string, pendingReview = false): Promise<number> {
    const id = await addMovie(user, title, pendingReview);
    await activity(user, 'movie', id);
    return id;
  }

  const activity = (
    user: number,
    collection: ActivityCollection,
    id: number,
    kind = 'finished',
    updatedAt = iso(),
  ) =>
    db.run(
      `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT DO UPDATE SET updated_at = excluded.updated_at`,
      user,
      kind,
      collection,
      id,
      iso().slice(0, 10),
      updatedAt,
    );

  async function addSeason(user: number, title: string, pendingReview = false) {
    return scope.run(user, async () => {
      const series = await repos.series.create({ ...emptySeries(), title });
      const season = await repos.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        episodeCount: 9,
        status: 'in_progress',
        pendingReview,
      });
      return { seriesId: series.id, seasonId: season.id };
    });
  }

  const watch = (user: number, seasonId: number, ...episodes: number[]) =>
    scope.run(user, () =>
      new SeasonEpisodesService({
        seasons: repos.seasons,
        series: repos.series,
        catalog: repos.seasonEpisodes,
        catalogStore: repos.seasonCatalogBackfill,
        watches: repos.episodeWatches,
        filler: repos.seasonFiller,
        activity: new ActivityRecorder(),
        now,
      } as ConstructorParameters<typeof SeasonEpisodesService>[0]).update(seasonId, {
        op: 'mark',
        keys: episodes.map((episode) => `s1e${episode}`),
        date: iso().slice(0, 10),
      }),
    );

  async function comment(author: number, handle: string, itemId: number, body = 'Hola') {
    const entry = { handle, collection: 'movie' as const, itemId };
    const id = await repos.entryThreads.addComment(author, entry, body, iso(), '2000');
    expect(id).toBeDefined();
    clock += 1;
  }

  const react = (author: number, handle: string, itemId: number) =>
    repos.entryThreads.setReaction(author, { handle, collection: 'movie', itemId }, 'fire', iso());

  beforeEach(async () => {
    clock = START;
    sent = [];
    db = await backend.open();
    repos = db.repositories(scope);
    for (const name of ['Ana', 'Luis', 'Eva']) await repos.users.create({ name, email: null });
    await publish(OWNER, 'owner');
    await publish(ANA, 'ana');
    await publish(LUIS, 'luis');
    await publish(EVA, 'eva');
    await device(OWNER);
    job = new CommunityPushJob(
      repos.communityPush,
      (to) => ({
        deliver: async (title, body, options) => {
          const { url, tag, imageUrl } = options ?? {};
          sent.push({ to, title, body, url, tag, ...(imageUrl ? { imageUrl } : {}) });
          return { devices: 1, delivered: 0 };
        },
      }),
      now,
    );
  });

  afterAll(() => backend.dispose());

  it('waits 20 minutes after the last episode, then 3 hours to tell about the next ones together', async () => {
    await follow(OWNER, ANA);
    const { seriesId, seasonId } = await addSeason(ANA, 'Severance');
    for (const episode of [1, 2, 3, 4]) {
      at(episode * 3 * MINUTE);
      await watch(ANA, seasonId, episode);
      expect(await run()).toEqual([]);
    }
    at(32 * MINUTE - 1);
    expect(await run()).toEqual([]);
    at(32 * MINUTE);
    expect(await run()).toEqual([
      {
        to: OWNER,
        title: 'Novedades de Ana',
        body: 'Ana vio 1x01 a 1x04 de Severance',
        url: `/people/ana/series/${seriesId}`,
        tag: 'community-2',
      },
    ]);
    expect(await run()).toEqual([]);

    at(92 * MINUTE);
    await watch(ANA, seasonId, 5);
    at(100 * MINUTE);
    await watch(ANA, seasonId, 6);
    at(32 * MINUTE + 3 * HOUR - 1);
    expect(await run()).toEqual([]);
    at(32 * MINUTE + 3 * HOUR);
    expect((await run()).map(({ body }) => body)).toEqual(['Ana vio 1x01 a 1x06 de Severance']);
    at(12 * HOUR);
    expect(await run()).toEqual([]);
  });

  it('loses nothing of someone who is still adding when an earlier title has settled', async () => {
    await follow(OWNER, ANA);
    at(MINUTE);
    await finishMovie(ANA, 'Dune');
    at(16 * MINUTE);
    await finishMovie(ANA, 'Arrival');
    at(25 * MINUTE);
    expect(await run()).toEqual([]);
    at(36 * MINUTE);
    expect(await run()).toMatchObject([
      { body: 'Ana vio Arrival y vio Dune', url: '/community', tag: 'community-2' },
    ]);
  });

  it('joins several people in one notification, and leaves out who has the bell off', async () => {
    await follow(OWNER, ANA);
    await follow(OWNER, LUIS);
    at(MINUTE);
    await finishMovie(ANA, 'Dune');
    await finishMovie(LUIS, 'Heat');
    at(30 * MINUTE);
    const [both, ...rest] = await run();
    expect(rest).toEqual([]);
    expect(both).toMatchObject({ url: '/community', tag: 'community' });
    expect(both?.title).toMatch(/^Novedades de (Ana y Luis|Luis y Ana)$/);

    await follow(OWNER, LUIS, false);
    at(5 * HOUR);
    await finishMovie(ANA, 'Alien');
    await finishMovie(LUIS, 'Ran');
    at(6 * HOUR);
    expect(await run()).toMatchObject([
      {
        title: 'Novedades de Ana',
        body: 'Ana vio Alien',
        imageUrl: expect.stringMatching(/^https:\/\/image\.tmdb\.org\//),
      },
    ]);
    expect((await repos.community.follows(OWNER)).map(({ notify }) => notify)).toEqual([
      true,
      false,
    ]);
  });

  it('tells a user about activity at most every 30 minutes', async () => {
    await follow(OWNER, ANA);
    await follow(OWNER, LUIS);
    at(MINUTE);
    await finishMovie(ANA, 'Dune');
    at(20 * MINUTE);
    await finishMovie(LUIS, 'Heat');
    at(21 * MINUTE);
    expect(await run()).toMatchObject([{ title: 'Novedades de Ana' }]);
    at(51 * MINUTE - 1);
    expect(await run()).toEqual([]);
    at(51 * MINUTE);
    expect(await run()).toMatchObject([{ title: 'Novedades de Luis' }]);
  });

  it('names two people and two titles at most, in the language of the user', async () => {
    await repos.settings.save(OWNER, { ...NO_SETTINGS, language: 'en' });
    for (const id of [ANA, LUIS, EVA]) await follow(OWNER, id);
    at(MINUTE);
    for (const title of ['A', 'B', 'C', 'D']) await finishMovie(ANA, title);
    at(30 * MINUTE);
    expect((await run())[0]?.body).toMatch(/^Ana watched \w, watched \w, and 2 more titles$/);
    at(5 * HOUR);
    for (const id of [ANA, LUIS, EVA]) await finishMovie(id, `From ${id}`);
    at(6 * HOUR);
    expect((await run())[0]?.title).toMatch(/^News from \w+, \w+, and 1 more$/);
  });

  it('never tells about what a public page does not show', async () => {
    await follow(OWNER, ANA);
    await follow(OWNER, LUIS);
    at(MINUTE);
    const { seasonId } = await addSeason(ANA, 'Severance', true);
    await watch(ANA, seasonId, 1);
    await finishMovie(ANA, 'Dune', true);
    await finishMovie(LUIS, 'Heat');
    await publish(LUIS, 'luis', false);
    at(HOUR);
    expect(await run()).toEqual([]);
  });

  it('tells about a comment and a reaction at once, but never about the own ones', async () => {
    const dune = await addMovie(OWNER, 'Dune');
    await comment(OWNER, 'owner', dune, 'Mine');
    await react(OWNER, 'owner', dune);
    expect(await run()).toEqual([]);
    await comment(ANA, 'owner', dune, 'Me **encanta** [esto](https://example.com)\n\nmucho');
    expect(await run()).toEqual([
      {
        to: OWNER,
        title: 'Ana comentó tu reseña de Dune',
        body: '«Me encanta esto mucho»',
        url: `/people/owner/movies/${dune}`,
        tag: 'community-comments',
        imageUrl: expect.stringMatching(/^https:\/\/image\.tmdb\.org\//),
      },
    ]);
    expect(await run()).toEqual([]);
    await react(LUIS, 'owner', dune);
    expect(await run()).toMatchObject([{ title: 'Luis reaccionó con 🔥 a tu reseña de Dune' }]);
    expect(await run()).toEqual([]);
  });

  it('sums up several comments and reactions, and opens the entry when they share it', async () => {
    const dune = await addMovie(OWNER, 'Dune');
    await comment(ANA, 'owner', dune);
    await comment(LUIS, 'owner', dune);
    await react(LUIS, 'owner', dune);
    expect(await run()).toMatchObject([
      {
        title: 'Comentarios y reacciones',
        body: '2 comentarios y 1 reacción en tu ficha de Dune',
        url: `/people/owner/movies/${dune}`,
      },
    ]);
    const heat = await addMovie(OWNER, 'Heat');
    await comment(ANA, 'owner', dune);
    await comment(ANA, 'owner', heat);
    await react(ANA, 'owner', heat);
    expect(await run()).toMatchObject([
      { body: '2 comentarios y 1 reacción en tus fichas', url: '/community' },
    ]);
  });

  it('sends comments before activity, one notification per turn', async () => {
    await follow(OWNER, ANA);
    at(MINUTE);
    const dune = await addMovie(OWNER, 'Dune');
    await finishMovie(ANA, 'Heat');
    at(30 * MINUTE);
    await comment(ANA, 'owner', dune);
    expect(await job.run(now(), 1)).toEqual({ processed: 1, more: true });
    expect(await job.run(now(), 1)).toEqual({ processed: 1, more: true });
    expect(await job.run(now(), 1)).toEqual({ processed: 0, more: false });
    expect(sent.map(({ title }) => title)).toEqual([
      'Ana comentó tu reseña de Dune',
      'Novedades de Ana',
    ]);
  });

  it('gives the owner and whoever commented before their own notification of the same comment', async () => {
    await device(ANA);
    const dune = await addMovie(OWNER, 'Dune');
    await comment(LUIS, 'owner', dune, 'Before Ana');
    await comment(ANA, 'owner', dune, 'Ana was here');
    await run();
    await comment(LUIS, 'owner', dune, 'After Ana');
    const pushes = await run();
    expect(pushes.sort((a, b) => a.to - b.to)).toMatchObject([
      { to: OWNER, title: 'Luis comentó tu reseña de Dune', body: '«After Ana»' },
      { to: ANA, title: 'Luis comentó la reseña de Dune de Owner', body: '«After Ana»' },
    ]);
    expect(await run()).toEqual([]);
    await comment(OWNER, 'owner', dune, 'Thanks');
    expect(await run()).toMatchObject([{ to: ANA, title: 'Owner comentó su reseña de Dune' }]);
    expect(await run()).toEqual([]);
  });

  it('gives whoever commented before theirs when the owner was told first, and the other way round', async () => {
    const dune = await addMovie(OWNER, 'Dune');
    await comment(ANA, 'owner', dune);
    await run();
    await comment(LUIS, 'owner', dune, 'One');
    expect(await run()).toMatchObject([{ to: OWNER }]);
    await device(ANA);
    expect(await run()).toMatchObject([{ to: ANA, body: '«One»' }]);

    await scope.run(OWNER, () =>
      repos.pushSubscriptions.deleteByEndpoint(`https://push.example/${OWNER}`),
    );
    await comment(LUIS, 'owner', dune, 'Two');
    expect(await run()).toMatchObject([{ to: ANA, body: '«Two»' }]);
    await device(OWNER);
    expect(await run()).toMatchObject([{ to: OWNER, body: '«Two»' }]);
  });

  it('does not tell whoever commented about an entry that is no longer shown', async () => {
    await device(ANA);
    const dune = await addMovie(OWNER, 'Dune');
    await comment(ANA, 'owner', dune);
    await run();
    await comment(LUIS, 'owner', dune);
    await publish(OWNER, 'owner', false);
    expect(await run()).toEqual([]);
    await publish(OWNER, 'owner');
    await scope.run(OWNER, () => repos.movies.update(dune, { pendingReview: true }));
    expect(await run()).toEqual([]);
    await scope.run(OWNER, () => repos.movies.update(dune, { pendingReview: false }));
    expect((await run()).map(({ to }) => to).sort()).toEqual([OWNER, ANA]);
  });

  it('leaves out people whose account is waiting to be deleted', async () => {
    await follow(OWNER, ANA);
    at(MINUTE);
    const dune = await addMovie(OWNER, 'Dune');
    await comment(ANA, 'owner', dune);
    await finishMovie(ANA, 'Heat');
    await repos.accounts.requestDeletion(ANA, iso());
    at(HOUR);
    expect(await run()).toEqual([]);
  });

  it('stays silent from 23:00 to 9:00 in Madrid and then tells what piled up', async () => {
    await follow(OWNER, ANA);
    clock = Date.parse('2026-12-21T21:30:00Z');
    const dune = await addMovie(OWNER, 'Dune');
    await finishMovie(ANA, 'Heat');
    clock = Date.parse('2026-12-21T22:30:00Z');
    await comment(ANA, 'owner', dune);
    expect(await run()).toEqual([]);
    clock = Date.parse('2026-12-22T07:59:59Z');
    expect(await run()).toEqual([]);
    clock = Date.parse('2026-12-22T08:00:00Z');
    expect((await run()).map(({ title }) => title)).toEqual([
      'Ana comentó tu reseña de Dune',
      'Novedades de Ana',
    ]);
  });

  it('tells nothing older than 48 hours to whoever turns a device or a setting on later', async () => {
    await db.run('DELETE FROM push_subscription');
    await follow(OWNER, ANA);
    at(MINUTE);
    const dune = await addMovie(OWNER, 'Dune');
    await comment(ANA, 'owner', dune, 'Old');
    await react(ANA, 'owner', dune);
    await finishMovie(ANA, 'Heat');
    at(2 * MINUTE + 48 * HOUR);
    await device(OWNER);
    expect(await run()).toEqual([]);

    await repos.settings.save(OWNER, {
      ...NO_SETTINGS,
      communityAlerts: false,
      commentAlerts: false,
    });
    await comment(ANA, 'owner', dune, 'New');
    await finishMovie(ANA, 'Ran');
    clock += HOUR;
    expect(await run()).toEqual([]);
    await repos.settings.save(OWNER, NO_SETTINGS);
    expect((await run()).map(({ body }) => body)).toEqual(['«New»', 'Ana vio Ran']);
  });

  it('erases the marks with the account', async () => {
    await follow(OWNER, ANA);
    at(MINUTE);
    await finishMovie(ANA, 'Heat');
    at(HOUR);
    await run();
    const logger = { info: () => {}, error: () => {} };
    await repos.accounts.requestDeletion(ANA, iso());
    clock += 8 * 24 * HOUR;
    await new AccountDeletionService(repos.accounts, repos.users, null, null, logger, now).eraseDue(
      1,
    );
    expect(await db.query('SELECT * FROM follow')).toEqual([]);
  });
});
