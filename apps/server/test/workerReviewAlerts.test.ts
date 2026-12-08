import { readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashSecret } from '../src/auth/hashSecret.js';
import { generateVapidKeys } from '../src/push/generateVapidKeys.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import { createWorkerServices } from '../src/worker/createWorkerServices.js';
import { TICK_REMINDER_USERS } from '../src/worker/ScheduledTick.js';
import { reviewReminderSubrequests } from '../src/review-alerts/reviewReminderSubrequests.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import type { WorkerServices } from '../src/worker/WorkerServices.js';
import { PushNotifier } from '../src/push/PushNotifier.js';
import { WebPushSender } from '../src/push/WebPushSender.js';
import { PendingReviewNotifier } from '../src/review-alerts/PendingReviewNotifier.js';
import { ReviewReminderJob } from '../src/review-alerts/ReviewReminderJob.js';
import { createD1Repositories } from '../src/storage/d1/createD1Repositories.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { SubrequestCounter } from './support/SubrequestCounter.js';
import { EMPTY_PLAN } from './support/connectorHarness.js';
import { PushSubscriber } from './support/PushSubscriber.js';

const CONNECTOR_SECRET = 'mt_test-review-connector';
const MARKED_AT = Date.parse('2026-12-08T10:00:00.000Z');
const HOUR_MS = 3_600_000;

type D1 = Awaited<ReturnType<Miniflare['getD1Database']>>;

let miniflare: Miniflare;
let DB: D1;
let services: WorkerServices;
let app: ReturnType<typeof createWorkerApp>;
let device: PushSubscriber;
let pushed: Record<string, unknown>[];

beforeAll(async () => {
  miniflare = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response(null); } };',
    d1Databases: { DB: 'metrack-review-alerts' },
    r2Buckets: ['IMAGES'],
  });
  DB = await miniflare.getD1Database('DB');
  const IMAGES = await miniflare.getR2Bucket('IMAGES');
  await applyD1Migrations(DB);
  await DB.batch(
    [
      readFileSync(new URL('../d1/seed/test-data.sql', import.meta.url), 'utf8'),
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'connector', '${hashSecret(CONNECTOR_SECRET)}', 'connector', '2026-01-01T00:00:00.000Z')`,
      "UPDATE user_setting SET jellyfin_user = 'owner-jf' WHERE user_id = 1",
    ].map((sql) => DB.prepare(sql)),
  );
  const vapid = await generateVapidKeys();
  const env = {
    DB,
    IMAGES,
    DEV_LOGIN: 'true',
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: 'mailto:ops@example.com',
  } as unknown as WorkerEnv;
  const now = () => new Date(MARKED_AT);
  services = createWorkerServices(env, now);
  app = createWorkerApp(env, now, services);
});

afterAll(async () => {
  await miniflare.dispose();
});

beforeEach(async () => {
  device = new PushSubscriber();
  pushed = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation((async (
    _input: string | URL | Request,
    init?: RequestInit,
  ) => {
    pushed.push(JSON.parse(device.decrypt(init?.body as Uint8Array)));
    return new Response(null, { status: 201 });
  }) as typeof fetch);
  await DB.prepare('DELETE FROM push_subscription').run();
});

const json = (headers: Record<string, string>) => ({
  ...headers,
  'content-type': 'application/json',
});

async function signIn(): Promise<string> {
  const response = await app.request('http://localhost/api/auth/dev-login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ userId: 1 }),
  });
  const cookie = (response.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  await app.request('http://localhost/api/push/subscriptions', {
    method: 'POST',
    headers: json({ cookie }),
    body: JSON.stringify({
      endpoint: 'https://push.example/phone',
      keys: { p256dh: device.p256dh, auth: device.auth },
    }),
  });
  return cookie;
}

const reviewPushes = () => pushed.filter((m) => String(m.tag ?? '').startsWith('review-'));

const connector = { authorization: `Bearer ${CONNECTOR_SECRET}` };

async function syncMovie(title: string, tmdbId: number): Promise<Response> {
  const state = await app.request('http://localhost/api/connector/users/1/sync-state', {
    headers: connector,
  });
  const { contentVersion } = (await state.json()) as { contentVersion: number };
  return app.request('http://localhost/api/connector/users/1/sync', {
    method: 'POST',
    headers: json(connector),
    body: JSON.stringify({
      contentVersion,
      plan: {
        ...EMPTY_PLAN,
        movies: [
          {
            action: 'create',
            movieId: null,
            jellyfinId: `jf-${tmdbId}`,
            tmdbId,
            title,
            year: null,
            startedAt: null,
            finishedAt: '2026-12-08',
            rewatches: [],
            missingRating: true,
          },
        ],
      },
    }),
  });
}

const reminders = async () =>
  (await DB.prepare('SELECT subject_type, subject_id, due_at FROM review_reminder').all()).results;

describe('review notifications on the Worker over D1', () => {
  it('pushes right away when the connector sync leaves a movie pending review, and keeps the response as it was', async () => {
    await signIn();
    const response = await syncMovie('Alien', 348);
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['created', 'result']);
    const id = (body.created as { type: string; id: number }[])[0]!.id;
    expect(reviewPushes()).toEqual([
      {
        title: 'Por reseñar: Alien',
        body: 'Toca para ponerle nota y reseña.',
        tag: `review-movie-${id}`,
        url: `/movies/${id}/edit?focus=review`,
        actions: [{ action: 'publish', title: 'Publicar sin reseña', path: `/api/movies/${id}` }],
      },
    ]);
    expect(await reminders()).toEqual([]);
  });

  it('reminds two hours after a title is marked by hand, once, from the hourly tick', async () => {
    const cookie = await signIn();
    const marked = await app.request('http://localhost/api/movies/1', {
      method: 'PATCH',
      headers: json({ cookie }),
      body: JSON.stringify({ pendingReview: true }),
    });
    expect(marked.status).toBe(200);
    expect(reviewPushes()).toEqual([]);
    expect(await reminders()).toEqual([
      { subject_type: 'movie', subject_id: 1, due_at: '2026-12-08T12:00:00.000Z' },
    ]);
    await services.scheduled.run(MARKED_AT + HOUR_MS);
    expect(reviewPushes()).toEqual([]);
    await services.scheduled.run(MARKED_AT + 2 * HOUR_MS);
    expect(reviewPushes()).toEqual([
      expect.objectContaining({
        title: 'Por reseñar: Sample Movie',
        url: '/movies/1/edit?focus=review',
      }),
    ]);
    expect(await reminders()).toEqual([]);
    await services.scheduled.run(MARKED_AT + 3 * HOUR_MS);
    expect(reviewPushes()).toHaveLength(1);
  });

  it('publishing without a review, as the notification button does, drops the reminder', async () => {
    const cookie = await signIn();
    const patch = (pendingReview: boolean) =>
      app.request('http://localhost/api/movies/1', {
        method: 'PATCH',
        headers: json({ cookie }),
        body: JSON.stringify({ pendingReview }),
      });
    await patch(false);
    expect((await patch(true)).status).toBe(200);
    expect(await reminders()).toHaveLength(1);
    const published = await patch(false);
    expect(published.status).toBe(200);
    expect(((await published.json()) as { pendingReview: boolean }).pendingReview).toBe(false);
    expect(await reminders()).toEqual([]);
  });

  it('sends nothing after the user turns review notifications off', async () => {
    const cookie = await signIn();
    const off = await app.request('http://localhost/api/settings', {
      method: 'PATCH',
      headers: json({ cookie }),
      body: JSON.stringify({ reviewAlerts: false }),
    });
    expect(((await off.json()) as { reviewAlerts: boolean }).reviewAlerts).toBe(false);
    expect((await syncMovie('Heat', 949)).status).toBe(200);
    expect(reviewPushes()).toEqual([]);
    const own = await app.request('http://localhost/api/settings', { headers: { cookie } });
    expect(
      ((await own.json()) as { settings: { reviewAlerts: boolean } }).settings.reviewAlerts,
    ).toBe(false);
  });

  it('spends a bounded number of subrequests on one user’s reminders, however many are due', async () => {
    const cookie = await signIn();
    const counter = new SubrequestCounter();
    const repositories = createD1Repositories(
      counter.database(DB as unknown as D1Database),
      services.scope,
    );
    const { movies, series, seasons, videogames, books } = repositories;
    const sender = new WebPushSender(services.config.vapid!, services.logger, (input, init) => {
      counter.fetch += 1;
      return fetch(input, init);
    });
    const job = new ReviewReminderJob(
      repositories.reviewReminders,
      new PendingReviewNotifier({
        settings: repositories.settings,
        titles: { movies, series, seasons, videogames, books },
        scope: services.scope,
        notifierFor: (userId) =>
          new PushNotifier(
            userId,
            repositories.pushSubscriptions,
            services.scope,
            sender,
            services.logger,
          ),
        logger: services.logger,
      }),
    );
    const mark = (path: string) =>
      app.request(`http://localhost/api/${path}`, {
        method: 'PATCH',
        headers: json({ cookie }),
        body: JSON.stringify({ pendingReview: true }),
      });
    await DB.prepare('UPDATE user_setting SET review_alerts = 1').run();
    await DB.prepare('DELETE FROM review_reminder').run();
    for (const path of ['movies/1', 'seasons/1', 'games/1'])
      expect((await mark(path)).status).toBe(200);
    const at = new Date(MARKED_AT + 2 * HOUR_MS);

    counter.reset();
    expect(await job.run(at, TICK_REMINDER_USERS)).toBe(3);
    expect(counter.fetch).toBe(3);
    expect(counter.billed).toBeLessThanOrEqual(reviewReminderSubrequests(1));
    const titles = counter.billed;

    const rows = Array.from(
      { length: 70 },
      (_, index) => `(1, 'videogame', ${index + 100}, '2026-12-08T11:00:00.000Z')`,
    );
    await DB.prepare(
      `INSERT INTO review_reminder (user_id, subject_type, subject_id, due_at) VALUES ${rows.join(', ')}`,
    ).run();
    pushed.length = 0;
    counter.reset();
    expect(await job.run(at, TICK_REMINDER_USERS)).toBe(1);
    expect(reviewPushes()).toEqual([
      expect.objectContaining({ title: '70 títulos por reseñar', url: '/' }),
    ]);
    expect(counter.billed).toBeLessThan(titles);
    expect(counter.billed).toBeLessThanOrEqual(3 + 1 + 2);
    expect(await reminders()).toEqual([]);
  });
});
