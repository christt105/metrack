import type { ActivityCollection } from '@metrack/domain';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AccountDeletionService } from '../src/account/AccountDeletionService.js';
import { ActivityRecorder } from '../src/community/ActivityRecorder.js';
import { buildCommunityPush } from '../src/community/buildCommunityPush.js';
import { CommunityNewsClaimer } from '../src/community/CommunityNewsClaimer.js';
import { CommunityPushJob } from '../src/community/CommunityPushJob.js';
import { emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { SeasonEpisodesService } from '../src/seasons/SeasonEpisodesService.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { NO_SETTINGS } from '../src/users/NO_SETTINGS.js';
import { createBackends } from './support/backends.js';
import { REFERENCE_ACTIVITY_SQL, referenceActivityPush } from './support/referenceActivityPush.js';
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
  let claimer: CommunityNewsClaimer;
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
    claimer = new CommunityNewsClaimer(repos.communityPush);
    job = new CommunityPushJob(claimer, (to) => ({
      deliver: async (title, body, options) => {
        const { url, tag, imageUrl } = options ?? {};
        sent.push({ to, title, body, url, tag, ...(imageUrl ? { imageUrl } : {}) });
        return { devices: 1, delivered: 0 };
      },
    }));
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

  /** Both callers read what is due before either of them claims it. */
  async function overlap(callers = 2) {
    let waiting = callers;
    let open = () => {};
    const everyone = new Promise<void>((resolve) => (open = resolve));
    const together = async <T>(due: T): Promise<T> => {
      waiting -= 1;
      if (waiting === 0) open();
      await everyone;
      return due;
    };
    const { communityPush } = repos;
    const racing = new CommunityNewsClaimer({
      nextFeedback: async (oldest) => {
        const due = await communityPush.nextFeedback(oldest);
        return due && together(due);
      },
      nextActivity: async (limits) => {
        const due = await communityPush.nextActivity(limits);
        return due && together(due);
      },
      title: (item) => communityPush.title(item),
      claimFeedback: (due, time) => communityPush.claimFeedback(due, time),
      claimActivity: (due, time) => communityPush.claimActivity(due, time),
    });
    return Promise.all(Array.from({ length: callers }, () => racing.claim(now())));
  }

  const lost = { claimed: null, more: true };

  it('hands the same comments, reactions and activity to only one of two overlapping calls', async () => {
    await device(ANA);
    await follow(OWNER, ANA);
    at(MINUTE);
    const dune = await addMovie(OWNER, 'Dune');
    await finishMovie(ANA, 'Heat');
    await comment(ANA, 'owner', dune, 'First');
    await run();
    at(HOUR);
    await comment(LUIS, 'owner', dune, 'Second');
    await react(LUIS, 'owner', dune);

    const feedback = await overlap();
    expect(feedback.filter(({ claimed }) => claimed)).toMatchObject([
      { claimed: { userId: OWNER, news: { comments: 1, reactions: 1, threads: 0 } }, more: true },
    ]);
    expect(feedback).toContainEqual(lost);

    const thread = await overlap();
    expect(thread.filter(({ claimed }) => claimed)).toMatchObject([
      { claimed: { userId: ANA, news: { comments: 0, reactions: 0, threads: 1 } } },
    ]);
    expect(thread).toContainEqual(lost);

    const activity = await overlap(3);
    expect(activity.filter(({ claimed }) => claimed)).toMatchObject([
      { claimed: { userId: OWNER, news: { kind: 'activity', personCount: 1 } } },
    ]);
    expect(activity.filter(({ claimed }) => !claimed)).toEqual([lost, lost]);
    expect(await claimer.claim(now())).toEqual({ claimed: null, more: false });
  });

  it('hands over only the part of the comments that another call did not take', async () => {
    const dune = await addMovie(OWNER, 'Dune');
    await comment(ANA, 'owner', dune, 'One');
    const { communityPush } = repos;
    const early = (await communityPush.nextFeedback('2000'))!;
    await comment(LUIS, 'owner', dune, 'Two');
    const late = (await communityPush.nextFeedback('2000'))!;
    expect((await communityPush.claimFeedback(early, iso())).map(({ body }) => body)).toEqual([
      'One',
    ]);
    expect((await communityPush.claimFeedback(late, iso())).map(({ body }) => body)).toEqual([
      'Two',
    ]);
    expect(await communityPush.claimFeedback(late, iso())).toEqual([]);
  });

  it('leaves the marks of the people alone when it loses the activity', async () => {
    await follow(OWNER, ANA);
    at(MINUTE);
    await finishMovie(ANA, 'Heat');
    at(HOUR);
    const limits = { oldest: '2000', settled: iso(), personBefore: iso(), userBefore: iso() };
    const due = (await repos.communityPush.nextActivity({ ...limits, today: '2999-01-01' }))!;
    expect(await repos.communityPush.claimActivity(due, iso())).toBe(true);
    const marks = await db.query('SELECT follower_id, followee_id, notified_at FROM follow');
    expect(marks).toMatchObject([{ notified_at: iso() }]);
    clock += MINUTE;
    expect(await repos.communityPush.claimActivity(due, iso())).toBe(false);
    expect(await db.query('SELECT follower_id, followee_id, notified_at FROM follow')).toEqual(
      marks,
    );
  });

  it('marks before it sends, so a notification that fails is never sent again', async () => {
    await follow(OWNER, ANA);
    at(MINUTE);
    const dune = await addMovie(OWNER, 'Dune');
    await finishMovie(ANA, 'Heat');
    await comment(ANA, 'owner', dune);
    at(HOUR);
    const marked: unknown[] = [];
    const dying = new CommunityPushJob(claimer, () => ({
      deliver: async () => {
        const [row] = await db.query(
          `SELECT (SELECT notified_at FROM comment) AS comment, (SELECT notified_at FROM follow) AS follow`,
        );
        marked.push(row);
        throw new Error('killed');
      },
    }));
    await expect(dying.run(now(), 1)).rejects.toThrow('killed');
    await expect(dying.run(now(), 1)).rejects.toThrow('killed');
    expect(marked).toEqual([
      { comment: iso(), follow: null },
      { comment: iso(), follow: iso() },
    ]);
    expect(await run()).toEqual([]);
  });

  it('says the same about activity as the full rows would', async () => {
    const people = [ANA, LUIS, EVA];
    await repos.settings.save(OWNER, { ...NO_SETTINGS, language: 'en' });
    for (const id of people) await follow(OWNER, id);
    const titles = new Map<number, [ActivityCollection, number][]>();
    for (const id of people) {
      const owned: [ActivityCollection, number][] = [];
      for (const name of ['A', 'B', 'C']) owned.push(['movie', await addMovie(id, name)]);
      for (const name of ['S', 'T']) {
        const { seriesId, seasonId } = await addSeason(id, name);
        const second = await scope.run(id, () =>
          repos.seasons.create({ ...emptySeason(), seriesId, number: 2, status: 'in_progress' }),
        );
        owned.push(['series', seriesId], ['season', seasonId], ['season', second.id]);
      }
      titles.set(id, owned);
    }
    let seed = 7;
    const random = (below: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % below;
    };
    const marks = 'UPDATE user_setting SET community_notified_at = NULL';
    const insert = (
      user: number,
      kind: string,
      [collection, id]: [ActivityCollection, number],
      day: string,
      minutes: number,
      episodes: number[],
    ) =>
      db.run(
        `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at, episode_count, episodes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
        user,
        kind,
        collection,
        id,
        day,
        new Date(START - minutes * MINUTE).toISOString(),
        episodes.length,
        JSON.stringify(episodes),
      );
    const compare = async () => {
      const time = (ms: number) => new Date(START - ms).toISOString();
      const expected = referenceActivityPush(
        await db.query(
          REFERENCE_ACTIVITY_SQL,
          time(48 * HOUR),
          time(20 * MINUTE),
          time(3 * HOUR),
          time(30 * MINUTE),
          '2026-12-21',
        ),
      );
      at(0);
      const { claimed } = await claimer.claim(now());
      const { title, body, options } = buildCommunityPush(claimed!.news);
      const { imageUrl = null, ...rest } = options;
      const told = await db.query(
        'SELECT followee_id FROM follow WHERE notified_at IS NOT NULL ORDER BY followee_id',
      );
      expect({
        title,
        body,
        ...rest,
        image: imageUrl,
        people: told.map((row) => Number(row.followee_id)),
      }).toEqual(expected);
      return body;
    };
    const bodies = new Set<string>();
    for (let round = 0; round < 40; round += 1) {
      await db.run('DELETE FROM activity');
      await db.run(marks);
      await db.run("UPDATE follow SET notified_at = NULL, created_at = '2026-01-01'");
      const active = people.slice(0, round % 4 === 3 ? 3 : round % 8 === 1 ? 2 : 1);
      for (let count = 1 + random(9); count > 0; count -= 1) {
        const user = active[random(active.length)]!;
        const title = titles.get(user)![random(9)]!;
        const kind =
          title[0] === 'season'
            ? ['episodes', 'episodes', 'finished', 'reviewed'][random(4)]!
            : ['finished', 'reviewed'][random(2)]!;
        const start = 1 + random(4);
        const episodes =
          kind === 'episodes'
            ? Array.from({ length: 1 + random(3) }, (_, index) => start + index * (1 + random(2)))
            : [];
        await insert(user, kind, title, `2026-12-${20 + random(2)}`, 21 + 5 * random(6), episodes);
      }
      bodies.add(await compare());
    }
    expect(bodies.size).toBeGreaterThan(15);

    await db.run('DELETE FROM activity');
    await db.run(marks);
    await db.run('UPDATE follow SET notified_at = NULL');
    await db.run(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 230)
       INSERT INTO movie (id, title) SELECT 5000 + i, 'Many ' || i FROM n`,
    );
    await db.run(
      `INSERT INTO movie_entry (user_id, movie_id, status) SELECT ${ANA}, id, 'completed' FROM movie WHERE id > 5000`,
    );
    await db.run(
      `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
       SELECT ${ANA}, 'finished', 'movie', id, '2026-12-21', '${new Date(START - HOUR).toISOString()}' FROM movie WHERE id > 5000`,
    );
    expect(await compare()).toBe('Ana watched Many 230, watched Many 229, and 198 more titles');
  });
});
