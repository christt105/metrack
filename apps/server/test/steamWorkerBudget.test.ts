import type { Miniflare } from 'miniflare';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { STEAM_APPLY_BATCH_SIZE } from '@metrack/domain';
import { hashSecret } from '../src/auth/hashSecret.js';
import { GAME_ARTWORK_COST } from '../src/backfill/GameArtworkCost.js';
import { STEAM_ACHIEVEMENTS_BUDGET } from '../src/steam/SteamAchievementsBudget.js';
import { STEAM_APPLY_BUDGET } from '../src/steam/SteamApplyBudget.js';
import {
  CATCH_UP_LIBRARY_STATEMENTS,
  STEAM_LIBRARY_REFRESH_BUDGET,
} from '../src/steam/SteamLibraryRefreshBudget.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { D1_OWNER } from './support/d1Backend.js';
import { solidImage } from './support/sampleImages.js';
import { SubrequestCounter } from './support/SubrequestCounter.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { localMiniflare } from './support/localMiniflare.js';

const FREE_PLAN_SUBREQUESTS = 50;
const SECRET = 'mt_steam-budget-secret';
const STEAM_ID = '76561198012345678';
const GAMES = Array.from({ length: 40 }, (_, index) => ({
  appid: 1000 + index,
  name: `Game ${index}`,
  playtime_forever: 60 + index,
  playtime_2weeks: index % 2 === 0 ? 5 : 0,
}));

const BIG_STEAM_ID = '76561198000000003';
const BIG_LIBRARY = Array.from({ length: 150 }, (_, index) => ({
  appid: 50_000 + index,
  playtime_forever: 100 + index,
  rtime_last_played: 1_790_000_000 + index,
}));

const MISSING_STEAM_ART = new Set([1002, 1003, 1019]);

let miniflare: Miniflare;
let rawDb: D1Database;
let app: ReturnType<typeof createWorkerApp>;
const counter = new SubrequestCounter();

async function network(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  counter.fetch += 1;
  const target = new URL(input instanceof Request ? input.url : input.toString());
  const url = `${target.origin}${target.pathname}`;
  if (url.endsWith('/GetOwnedGames/v1/')) {
    const owner = target.searchParams.get('steamid');
    return Response.json({ response: { games: owner === BIG_STEAM_ID ? BIG_LIBRARY : GAMES } });
  }
  if (url.endsWith('/GetPlayerAchievements/v1/')) {
    const appId = Number(target.searchParams.get('appid'));
    if (appId % 3 === 0) {
      return Response.json(
        { playerstats: { error: 'Requested app has no stats', success: false } },
        { status: 400 },
      );
    }
    if (appId % 3 === 1) return new Response('down', { status: 500 });
    return Response.json({
      playerstats: {
        success: true,
        achievements: [
          { apiname: 'A', achieved: 1, unlocktime: 1_700_000_000 },
          { apiname: 'B', achieved: 0, unlocktime: 0 },
        ],
      },
    });
  }
  if (url.endsWith('/GetGameAchievements/v1/')) {
    return Response.json({
      response: {
        achievements: [
          { internal_name: 'A', groupid: 0 },
          { internal_name: 'B', groupid: 1 },
        ],
        groups: [
          { groupid: 0, localized_name: '', dlcappid: 0 },
          { groupid: 1, localized_name: 'Expansion', dlcappid: 0 },
        ],
      },
    });
  }
  if (url === 'https://id.twitch.tv/oauth2/token') {
    return Response.json({ access_token: 't', expires_in: 3600 });
  }
  if (url === 'https://api.igdb.com/v4/external_games') {
    const uids = [...String(init?.body).matchAll(/"(\d+)"/g)].map((m) => m[1] ?? '');
    return Response.json(uids.map((uid) => ({ id: 1, uid, game: 100_000 + Number(uid) })));
  }
  if (url === 'https://api.igdb.com/v4/games') {
    const id = Number(/where id = (\d+);/.exec(String(init?.body))?.[1]);
    return Response.json([
      {
        id,
        name: `IGDB ${id}`,
        cover: { url: `//images.igdb.com/igdb/image/upload/t_thumb/c${id}.jpg` },
        screenshots: [{ url: `//images.igdb.com/igdb/image/upload/t_thumb/s${id}.jpg` }],
        genres: [{ name: 'Indie' }],
        external_games: [{ external_game_source: 1, uid: String(id - 100_000) }],
      },
    ]);
  }
  if (url.startsWith('https://www.steamgriddb.com/api/v2/games/steam/')) {
    return Response.json({ data: { id: 7 } });
  }
  const steamApp = /\/steam\/apps\/(\d+)\//.exec(url)?.[1];
  if (steamApp && MISSING_STEAM_ART.has(Number(steamApp)))
    return new Response('gone', { status: 404 });
  const shade = [...url].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 200;
  return new Response(new Uint8Array(await solidImage(8, 8, 'webp', { r: shade, g: 40, b: 90 })));
}

beforeAll(async () => {
  vi.stubGlobal('fetch', network);
  miniflare = localMiniflare({ d1: 'metrack-steam-budget', r2: true });
  const DB = await miniflare.getD1Database('DB');
  rawDb = DB as unknown as D1Database;
  const IMAGES = await miniflare.getR2Bucket('IMAGES');
  await applyD1Migrations(DB);
  await DB.batch(
    [
      D1_OWNER,
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'test', '${hashSecret(SECRET)}', 'write', '2026-01-01T00:00:00.000Z')`,
      `INSERT INTO user_setting (user_id, steam_id) VALUES (1, '${STEAM_ID}')`,
    ].map((sql) => DB.prepare(sql)),
  );
  app = createWorkerApp({
    DB: counter.database(DB as never),
    IMAGES: counter.bucket(IMAGES as never),
    IMAGE_ENCODED_BY: 'client',
    IGDB_CLIENT_ID: 'id',
    IGDB_CLIENT_SECRET: 'secret',
    STEAM_API_KEY: 'steam-key',
    STEAMGRIDDB_TOKEN: 'sgdb',
  } as unknown as WorkerEnv);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await miniflare.dispose();
});

afterEach(() => counter.reset());

async function apply(appIds: number[]): Promise<Response> {
  return await app.request('http://localhost/api/steam/apply', {
    method: 'POST',
    headers: { authorization: `Bearer ${SECRET}`, 'content-type': 'application/json' },
    body: JSON.stringify({ appIds: appIds.map(String) }),
  });
}

interface Outcome {
  appId: string;
  result: string;
}

async function run(appIds: number[]): Promise<{ outcomes: Outcome[]; subrequests: number }> {
  counter.reset();
  const response = await apply(appIds);
  expect(response.status).toBe(200);
  const outcomes = ((await response.json()) as { outcomes: Outcome[] }).outcomes;
  return { outcomes, subrequests: counter.total };
}

const ARTWORK_ROUTE_OVERHEAD = 5;

async function artwork(): Promise<{
  body: { processed: number; remaining: number };
  subrequests: number;
}> {
  counter.reset();
  const response = await app.request('http://localhost/api/steam/artwork', {
    method: 'POST',
    headers: { authorization: `Bearer ${SECRET}` },
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as { processed: number; remaining: number };
  return { body, subrequests: counter.total };
}

async function pendingRows(): Promise<Record<string, unknown>[]> {
  const { results } = await rawDb
    .prepare(
      'SELECT id, steam_appid, cover, banner, steamgriddb_id FROM videogame WHERE artwork_pending = 1 ORDER BY id',
    )
    .all();
  return results as Record<string, unknown>[];
}

async function importAndPrepare(appId: number): Promise<number> {
  const imported = await run([appId]);
  expect(imported.outcomes.map((outcome) => outcome.result)).toEqual(['imported']);
  const { body, subrequests } = await artwork();
  expect(body).toEqual({ processed: 1, remaining: 0 });
  return subrequests - ARTWORK_ROUTE_OVERHEAD;
}

const appIdsOf = (from: number, to: number) => GAMES.slice(from, to).map((game) => game.appid);
const IGDB_GAMES = appIdsOf(0, 20);
const UPDATE_GAMES = appIdsOf(20, 30);
const CATALOG_GAMES = appIdsOf(30, 40);

describe('Steam import against the Workers free plan subrequest limit', () => {
  beforeAll(async () => {
    const statements = [
      "INSERT INTO user (id, name, role, created_at) VALUES (2, 'Other', 'normal', '2026-01-01T00:00:00.000Z')",
      ...UPDATE_GAMES.flatMap((appId, index) => [
        `INSERT INTO videogame (id, igdb_id, steam_appid, title) VALUES (${100 + index}, ${5000 + index}, '${appId}', 'Own ${appId}')`,
        `INSERT INTO videogame_entry (user_id, videogame_id, status, time_spent_minutes) VALUES (1, ${100 + index}, 'paused', 1)`,
      ]),
      ...CATALOG_GAMES.flatMap((appId, index) => [
        `INSERT INTO videogame (id, igdb_id, steam_appid, title) VALUES (${200 + index}, ${6000 + index}, '${appId}', 'Shared ${appId}')`,
        `INSERT INTO videogame_entry (user_id, videogame_id, status) VALUES (2, ${200 + index}, 'completed')`,
      ]),
    ];
    await rawDb.batch(statements.map((sql) => rawDb.prepare(sql)));
  });

  it('measures the fixed cost of a request that writes nothing', async () => {
    const { subrequests } = await run([99_999]);
    expect(subrequests).toBeLessThanOrEqual(STEAM_APPLY_BUDGET.overhead);
  });

  it('keeps each kind of game within its budgeted cost', async () => {
    const igdb = await run(IGDB_GAMES.slice(0, 1));
    const igdbOne = await run(IGDB_GAMES.slice(11, 12));
    const igdbTwo = await run(IGDB_GAMES.slice(12, 14));
    const marginal = igdbTwo.subrequests - igdbOne.subrequests;
    expect(
      marginal,
      `one game ${igdbOne.subrequests}, two games ${igdbTwo.subrequests}`,
    ).toBeLessThanOrEqual(STEAM_APPLY_BUDGET.igdb);
    const update = await run(UPDATE_GAMES.slice(0, 1));
    const catalog = await run(CATALOG_GAMES.slice(0, 1));
    expect([igdb, update, catalog].map((r) => r.outcomes[0]?.result)).toEqual([
      'imported',
      'updated',
      'imported',
    ]);
    const note = `igdb ${igdb.subrequests}, update ${update.subrequests}, catalog ${catalog.subrequests}`;
    expect(igdb.subrequests, note).toBeLessThanOrEqual(
      STEAM_APPLY_BUDGET.overhead + STEAM_APPLY_BUDGET.igdb,
    );
    expect(update.subrequests, note).toBeLessThanOrEqual(
      STEAM_APPLY_BUDGET.overhead + STEAM_APPLY_BUDGET.update,
    );
    expect(catalog.subrequests, note).toBeLessThanOrEqual(
      STEAM_APPLY_BUDGET.overhead + STEAM_APPLY_BUDGET.catalog,
    );
  });

  it('defers the games of a batch of new IGDB games that do not fit, and finishes them on the next requests', async () => {
    let pending = IGDB_GAMES.slice(1, 1 + STEAM_APPLY_BATCH_SIZE);
    const sizes: number[] = [];
    const imported = new Set<string>();
    while (pending.length > 0) {
      const { outcomes, subrequests } = await run(pending);
      expect(subrequests).toBeLessThanOrEqual(FREE_PLAN_SUBREQUESTS);
      sizes.push(outcomes.filter((outcome) => outcome.result !== 'deferred').length);
      for (const outcome of outcomes) {
        if (outcome.result === 'imported') imported.add(outcome.appId);
      }
      pending = outcomes.filter((o) => o.result === 'deferred').map((o) => Number(o.appId));
    }
    expect(imported.size).toBe(STEAM_APPLY_BATCH_SIZE);
    expect(sizes[0], `games per request: ${sizes.join(', ')}`).toBeGreaterThanOrEqual(7);
  });

  it('stores the imported games with linked artwork and marks them as waiting for it', async () => {
    const rows = await pendingRows();
    const all = await rawDb
      .prepare('SELECT COUNT(*) AS n FROM videogame WHERE igdb_id >= 100000')
      .first();
    expect(rows.length).toBe(Number(all?.n));
    expect(rows.length).toBeGreaterThanOrEqual(1 + STEAM_APPLY_BATCH_SIZE);
    expect(rows.every((row) => String(row.cover).includes('steamstatic.com'))).toBe(true);
    expect(rows.every((row) => row.steamgriddb_id === null)).toBe(true);
  });

  it(
    'prepares the artwork of the imported games on request without passing the limit',
    { timeout: 60_000 },
    async () => {
      const idle = await artwork();
      expect(idle.body.processed).toBeGreaterThan(0);
      const measured: string[] = [`first ${idle.subrequests}`];
      let remaining = idle.body.remaining;
      expect(idle.subrequests).toBeLessThanOrEqual(FREE_PLAN_SUBREQUESTS);
      while (remaining > 0) {
        const next = await artwork();
        measured.push(`${next.body.processed} games ${next.subrequests}`);
        expect(next.subrequests, measured.join(', ')).toBeLessThanOrEqual(FREE_PLAN_SUBREQUESTS);
        expect(next.body.processed).toBeGreaterThan(0);
        remaining = next.body.remaining;
      }
      expect(await pendingRows()).toHaveLength(0);
      const finished = await rawDb
        .prepare(
          'SELECT steam_appid, cover, banner, steamgriddb_id FROM videogame WHERE igdb_id >= 100000 ORDER BY id',
        )
        .all();
      for (const row of finished.results as Record<string, unknown>[]) {
        expect(row.steamgriddb_id).toBe(7);
        const missing = MISSING_STEAM_ART.has(Number(row.steam_appid));
        expect(String(row.cover).includes('images.igdb.com')).toBe(missing);
        expect(String(row.banner).includes('images.igdb.com')).toBe(missing);
      }
    },
  );

  it('measures the fixed cost of an artwork request with nothing to prepare', async () => {
    const idle = await artwork();
    expect(idle.body).toEqual({ processed: 0, remaining: 0 });
    expect(idle.subrequests).toBeLessThanOrEqual(ARTWORK_ROUTE_OVERHEAD);
  });

  it('costs no more than budgeted for one game, with Steam art and with the IGDB fallback', async () => {
    const linked = await importAndPrepare(1018);
    const fallback = await importAndPrepare(1019);
    const note = `linked ${linked}, fallback ${fallback}`;
    expect(linked, note).toBeLessThanOrEqual(GAME_ARTWORK_COST.linked);
    expect(fallback, note).toBeLessThanOrEqual(GAME_ARTWORK_COST.fallback);
  });

  it('raises the time of a full batch of games in one request', async () => {
    const { outcomes, subrequests } = await run(UPDATE_GAMES.slice(1));
    expect(outcomes.map((o) => o.result)).toEqual(UPDATE_GAMES.slice(1).map(() => 'updated'));
    expect(subrequests).toBeLessThanOrEqual(FREE_PLAN_SUBREQUESTS);
  });

  it('adds a full batch of games the catalog already has in one request', async () => {
    const { outcomes, subrequests } = await run(CATALOG_GAMES.slice(1));
    expect(outcomes.map((o) => o.result)).toEqual(CATALOG_GAMES.slice(1).map(() => 'imported'));
    expect(subrequests).toBeLessThanOrEqual(FREE_PLAN_SUBREQUESTS);
  });
});

describe('Steam achievements against the Workers free plan subrequest limit', () => {
  async function refresh(body: object): Promise<{
    processed: number;
    failed: number;
    remaining: number;
    asOf: string;
    subrequests: number;
  }> {
    counter.reset();
    const response = await app.request('http://localhost/api/steam/achievements', {
      method: 'POST',
      headers: { authorization: `Bearer ${SECRET}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(200);
    const json = (await response.json()) as {
      processed: number;
      failed: number;
      remaining: number;
      asOf: string;
    };
    return { ...json, subrequests: counter.total };
  }

  it('keeps one game within its budgeted cost, answered or not', async () => {
    const ids = (
      (await rawDb.prepare('SELECT id, steam_appid FROM videogame ORDER BY id').all()).results as {
        id: number;
        steam_appid: string;
      }[]
    ).filter((row) => row.steam_appid !== null);
    const answered = ids.find((row) => Number(row.steam_appid) % 3 === 2);
    const failed = ids.find((row) => Number(row.steam_appid) % 3 === 1);
    expect(answered && failed).toBeTruthy();
    const ok = await refresh({ gameId: answered?.id });
    const down = await refresh({ gameId: failed?.id });
    const note = `answered ${ok.subrequests}, failed ${down.subrequests}`;
    expect(ok.failed + down.failed).toBe(1);
    expect(ok.subrequests, note).toBeLessThanOrEqual(
      STEAM_ACHIEVEMENTS_BUDGET.overhead + STEAM_ACHIEVEMENTS_BUDGET.game,
    );
    expect(down.subrequests, note).toBeLessThanOrEqual(
      STEAM_ACHIEVEMENTS_BUDGET.overhead + STEAM_ACHIEVEMENTS_BUDGET.game,
    );
  });

  it('keeps a game with a linked DLC within the cost of the game and its DLC', async () => {
    const answered = (
      (await rawDb.prepare('SELECT id, steam_appid FROM videogame ORDER BY id').all()).results as {
        id: number;
        steam_appid: string | null;
      }[]
    ).find((row) => row.steam_appid !== null && Number(row.steam_appid) % 3 === 2);
    expect(answered).toBeTruthy();
    await rawDb.batch(
      [
        "INSERT INTO videogame (id, igdb_id, title) VALUES (8800, 880000, 'Expansion')",
        `INSERT INTO videogame_entry (user_id, videogame_id, status, parent_id) VALUES (1, 8800, 'planned', ${answered?.id})`,
      ].map((sql) => rawDb.prepare(sql)),
    );
    const checked = await refresh({ gameId: answered?.id });
    expect(checked.failed).toBe(0);
    expect(checked.subrequests).toBeLessThanOrEqual(
      STEAM_ACHIEVEMENTS_BUDGET.overhead +
        STEAM_ACHIEVEMENTS_BUDGET.game +
        STEAM_ACHIEVEMENTS_BUDGET.dlc,
    );
    const dlc = await rawDb
      .prepare('SELECT achievements_total FROM videogame_entry WHERE videogame_id = 8800')
      .first();
    expect(dlc?.achievements_total).toBe(1);
  });

  it('checks the whole library in passes that never go over the limit', async () => {
    let asOf: string | undefined;
    const sizes: string[] = [];
    let checked = 0;
    for (;;) {
      const next = await refresh(asOf === undefined ? {} : { asOf });
      asOf = next.asOf;
      sizes.push(`${next.processed} games ${next.subrequests}`);
      expect(next.subrequests, sizes.join(', ')).toBeLessThanOrEqual(FREE_PLAN_SUBREQUESTS);
      expect(next.processed).toBeGreaterThan(0);
      checked += next.processed;
      if (next.remaining === 0) break;
    }
    const total = await rawDb
      .prepare('SELECT COUNT(*) AS n FROM videogame_entry WHERE user_id = 1 AND parent_id IS NULL')
      .first();
    expect(checked).toBe(Number(total?.n));
    const unchecked = await rawDb
      .prepare(
        'SELECT COUNT(*) AS n FROM videogame_entry WHERE user_id = 1 AND achievements_checked_at IS NULL',
      )
      .first();
    expect(Number(unchecked?.n)).toBe(0);
  });

  it('measures the fixed cost of a request that checks nothing', async () => {
    const idle = await refresh({ asOf: '2000-01-01T00:00:00.000Z' });
    expect(idle.processed).toBe(0);
    expect(idle.subrequests).toBeLessThanOrEqual(STEAM_ACHIEVEMENTS_BUDGET.overhead);
  });
});

describe('Steam library refresh against the Workers free plan subrequest limit', () => {
  const CONNECTOR_SECRET = 'mt_steam-refresh-connector';
  const OLD = '2020-01-01T00:00:00.000Z';

  async function step(): Promise<{ processed: number; more: boolean; subrequests: number }> {
    counter.reset();
    const response = await app.request('http://localhost/api/connector/maintenance/steam-library', {
      method: 'POST',
      headers: { authorization: `Bearer ${CONNECTOR_SECRET}` },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { processed: number; more: boolean };
    return { ...body, subrequests: counter.billed };
  }

  async function drain(): Promise<{ steps: number; sizes: string[] }> {
    const sizes: string[] = [];
    for (let steps = 1; steps <= 40; steps += 1) {
      const next = await step();
      sizes.push(`${next.subrequests}`);
      expect(next.subrequests, `subrequests per step: ${sizes.join(', ')}`).toBeLessThanOrEqual(
        FREE_PLAN_SUBREQUESTS,
      );
      if (!next.more) return { steps, sizes };
    }
    throw new Error(`the refresh did not finish: ${sizes.join(', ')}`);
  }

  beforeAll(async () => {
    await rawDb.batch(
      [
        "INSERT INTO user (id, name, role, created_at) VALUES (3, 'Big library', 'normal', '2026-01-01T00:00:00.000Z')",
        `INSERT INTO user_setting (user_id, steam_id) VALUES (3, '${BIG_STEAM_ID}')`,
        `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'connector', '${hashSecret(CONNECTOR_SECRET)}', 'connector', '2026-01-01T00:00:00.000Z')`,
        ...BIG_LIBRARY.flatMap((game, index) => [
          `INSERT INTO videogame (id, igdb_id, steam_appid, title) VALUES (${9000 + index}, ${90_000 + index}, '${game.appid}', 'Big ${index}')`,
          `INSERT INTO videogame_entry (user_id, videogame_id, status, time_spent_minutes) VALUES (3, ${9000 + index}, 'paused', 1)`,
        ]),
      ].map((sql) => rawDb.prepare(sql)),
    );
  });

  it('writes a library of 150 games in capped steps that stay within the limit and resume where they stopped', async () => {
    await rawDb.prepare('DELETE FROM steam_refresh').run();
    const { steps, sizes } = await drain();
    const expected = Math.ceil((3 * BIG_LIBRARY.length) / CATCH_UP_LIBRARY_STATEMENTS);
    expect(steps, sizes.join(', ')).toBeGreaterThanOrEqual(expected);
    const done = await rawDb
      .prepare(
        'SELECT COUNT(*) AS n FROM videogame_entry WHERE user_id = 3 AND last_played_at IS NOT NULL AND time_spent_minutes > 1',
      )
      .first();
    expect(Number(done?.n)).toBe(BIG_LIBRARY.length);
    const snapshots = await rawDb
      .prepare('SELECT COUNT(*) AS n FROM videogame_playtime_snapshot WHERE user_id = 3')
      .first();
    expect(Number(snapshots?.n)).toBe(BIG_LIBRARY.length);
    const days = await rawDb
      .prepare('SELECT COUNT(*) AS n FROM videogame_playtime_day WHERE user_id = 3')
      .first();
    expect(Number(days?.n)).toBe(BIG_LIBRARY.length);
    const due = await rawDb
      .prepare('SELECT COUNT(*) AS n FROM steam_refresh WHERE user_id = 3')
      .first();
    expect(Number(due?.n)).toBe(1);
    console.log(`library refresh: ${steps} steps, subrequests ${sizes.join(' ')}`);
  }, 60_000);

  it('writes nothing the next day when nothing changed', async () => {
    await rawDb.prepare('UPDATE steam_refresh SET refreshed_at = ?').bind(OLD).run();
    let writes = 0;
    for (;;) {
      const next = await step();
      writes += counter.sql.filter((sql) =>
        /^(UPDATE videogame_entry|INSERT INTO videogame_playtime)/.test(sql),
      ).length;
      if (!next.more) break;
    }
    expect(writes).toBe(0);
  });

  it('costs one query when nobody is due', async () => {
    const idle = await step();
    expect(idle).toMatchObject({ processed: 0, more: false });
    expect(idle.subrequests).toBeLessThanOrEqual(STEAM_LIBRARY_REFRESH_BUDGET.route + 1);
  });
});
