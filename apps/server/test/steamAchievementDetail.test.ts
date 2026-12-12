import { beforeEach, describe, expect, it } from 'vitest';
import type { FetchFn } from '../src/http/FetchFn.js';
import { SqliteUserSettingsRepository } from '../src/storage/sqlite/SqliteUserSettingsRepository.js';
import { SqliteVideogameRepository } from '../src/storage/sqlite/SqliteVideogameRepository.js';
import type { SteamAchievementsService } from '../src/steam/SteamAchievementsService.js';
import { SqliteSteamLibraryRepository } from '../src/storage/sqlite/SqliteSteamLibraryRepository.js';
import { createSteamServices } from '../src/steam/createSteamServices.js';
import { MemoryContentVersions } from '../src/site/MemoryContentVersions.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { NO_CATALOG_VERSION } from './support/NO_CATALOG_VERSION.js';

const STEAM_ID = '76561198012345678';
const SCHEMA = 'https://api.steampowered.com/ISteamUserStats/GetSchemaForGame/v2/';
const PLAYER = 'https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/';
const GROUPS = 'https://api.steampowered.com/IPlayerService/GetGameAchievements/v1/';
const PERCENT =
  'https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/';
const UNLOCK = 1_700_000_000;

type Answer = { status: number; body: unknown };

const schema = {
  game: {
    availableGameStats: {
      achievements: [
        { name: 'A', displayName: 'First', description: 'Do it', icon: 'i-a', icongray: 'g-a' },
        {
          name: 'B',
          displayName: 'Secret',
          hidden: 1,
          description: 'Spoiler',
          icon: 'i-b',
          icongray: 'g-b',
        },
        { name: 'C', displayName: 'Third', description: 'Again', icon: 'i-c', icongray: 'g-c' },
      ],
    },
  },
};

const player = (flags: boolean[]) => ({
  playerstats: {
    success: true,
    achievements: ['A', 'B', 'C'].slice(0, flags.length).map((apiname, index) => ({
      apiname,
      achieved: flags[index] ? 1 : 0,
      unlocktime: flags[index] ? UNLOCK + index : 0,
    })),
  },
});

let api: TestApi;
let service: SteamAchievementsService;
let calls: URL[];
let schemaAnswer: Answer;
let groupsAnswer: Answer;
let playerAnswers: Record<string, Answer>;
let percentAnswers: Record<string, Answer>;

const network = (async (input: string | URL | Request) => {
  const target = new URL(input instanceof Request ? input.url : input.toString());
  const base = `${target.origin}${target.pathname}`;
  calls.push(target);
  if (base === SCHEMA) return Response.json(schemaAnswer.body, { status: schemaAnswer.status });
  if (base === GROUPS) return Response.json(groupsAnswer.body, { status: groupsAnswer.status });
  if (base === PERCENT) {
    const answer = percentAnswers[target.searchParams.get('gameid') ?? ''];
    return Response.json(answer?.body ?? {}, { status: answer?.status ?? 500 });
  }
  if (base === PLAYER) {
    const answer = playerAnswers[target.searchParams.get('appid') ?? ''];
    return Response.json(answer?.body ?? {}, { status: answer?.status ?? 500 });
  }
  return new Response('x', { status: 404 });
}) as FetchFn;

beforeEach(async () => {
  calls = [];
  schemaAnswer = { status: 200, body: schema };
  groupsAnswer = { status: 200, body: { response: {} } };
  percentAnswers = {
    '10': {
      status: 200,
      body: {
        achievementpercentages: {
          achievements: [
            { name: 'A', percent: 63.2 },
            { name: 'B', percent: '4.5' },
            { name: 'C', percent: 9.99 },
          ],
        },
      },
    },
  };
  playerAnswers = {
    '10': { status: 200, body: player([true, false, true]) },
    '20': { status: 200, body: player([false, false, false]) },
    '30': {
      status: 400,
      body: { playerstats: { error: 'Requested app has no stats', success: false } },
    },
    '50': {
      status: 403,
      body: { playerstats: { error: 'Profile is not public', success: false } },
    },
  };
  api = await createTestApi(network, {
    extend: ({ db, scope }) => {
      const steam = createSteamServices(
        'steam-key',
        network,
        new SqliteVideogameRepository(db, scope),
        new SqliteUserSettingsRepository(db),
        new SqliteSteamLibraryRepository(db),
        scope,
        new MemoryContentVersions(NO_CATALOG_VERSION),
        { info: () => {}, error: () => {} },
        undefined,
      );
      service = steam.achievements as SteamAchievementsService;
      return { steamAchievements: steam.achievements };
    },
  });
  for (const [id, appId] of [
    [1, '10'],
    [2, '20'],
    [3, '30'],
    [5, '50'],
    [7, null],
  ] as const) {
    api.db.exec(
      `INSERT INTO videogame (id, igdb_id, steam_appid, title) VALUES (${id}, ${2000 + id}, ${appId === null ? 'NULL' : `'${appId}'`}, 'Game ${id}')`,
    );
    api.db.exec(
      `INSERT INTO videogame_entry (user_id, videogame_id, status) VALUES (1, ${id}, 'paused')`,
    );
  }
  api.db.exec(
    "INSERT INTO user (id, name, role, created_at) VALUES (2, 'Other', 'normal', '2026-01-01T00:00:00.000Z')",
  );
  api.db.exec(
    "INSERT INTO videogame (id, igdb_id, steam_appid, title) VALUES (8, 2008, '70', 'Theirs')",
  );
  api.db.exec(
    "INSERT INTO videogame_entry (user_id, videogame_id, status) VALUES (2, 8, 'planned')",
  );
});

const link = () =>
  api.app.inject({ method: 'PATCH', url: '/api/settings', payload: { steamId: STEAM_ID } });
const get = (id: number, query = '') =>
  api.app.inject({ method: 'GET', url: `/api/steam/achievements/${id}${query}` });
const game = async (id: number) =>
  (await api.app.inject({ method: 'GET', url: `/api/games/${id}` })).json();

describe('GET /api/steam/achievements/:gameId', () => {
  it('needs a linked Steam account', async () => {
    const response = await get(1);
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('steam_id_missing');
  });

  it('merges schema and unlocks, hides locked secrets and stores the counts', async () => {
    await link();
    const response = await get(1);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      state: 'ok',
      unlocked: 2,
      total: 3,
      achievements: [
        {
          apiName: 'C',
          groupId: 0,
          name: 'Third',
          description: 'Again',
          hidden: false,
          iconUrl: 'i-c',
          unlocked: true,
          unlockedAt: new Date((UNLOCK + 2) * 1000).toISOString(),
          percent: 9.99,
        },
        {
          apiName: 'A',
          groupId: 0,
          name: 'First',
          description: 'Do it',
          hidden: false,
          iconUrl: 'i-a',
          unlocked: true,
          unlockedAt: new Date(UNLOCK * 1000).toISOString(),
          percent: 63.2,
        },
        {
          apiName: 'B',
          groupId: 0,
          name: 'Secret',
          description: null,
          hidden: true,
          iconUrl: 'g-b',
          unlocked: false,
          unlockedAt: null,
          percent: 4.5,
        },
      ],
      sections: [{ groupId: 0, name: null, gameId: null, unlocked: 2, total: 3 }],
    });
    expect(await game(1)).toMatchObject({
      achievementsUnlocked: 2,
      achievementsTotal: 3,
      achievementsLastUnlockedAt: new Date((UNLOCK + 2) * 1000).toISOString().slice(0, 10),
    });
    expect((await game(1)).achievementsCheckedAt).not.toBeNull();
  });

  it('maps the user language to the Steam language and lets the query override it', async () => {
    await link();
    const languages = () =>
      calls.map((url) => url.searchParams.get('l') ?? url.searchParams.get('language'));
    await get(1);
    expect(languages()).toEqual(['english', 'english', 'english', null]);
    calls.length = 0;
    await api.app.inject({ method: 'PATCH', url: '/api/settings', payload: { language: 'es' } });
    await get(1);
    expect(languages()).toEqual(['spanish', 'spanish', 'spanish', null]);
    calls.length = 0;
    await get(1, '?language=en');
    expect(languages()).toEqual(['english', 'english', 'english', null]);
  });

  it('lists the achievements without percentages when Steam does not answer them', async () => {
    await link();
    percentAnswers = {};
    const detail = (await get(1)).json();
    expect(detail.state).toBe('ok');
    expect(detail.achievements).toHaveLength(3);
    expect(detail.achievements.map((a: { percent: number | null }) => a.percent)).toEqual([
      null,
      null,
      null,
    ]);
    expect(await game(1)).toMatchObject({ achievementsUnlocked: 2, achievementsTotal: 3 });
  });

  it('answers none for a game without stats and stores a total of 0', async () => {
    await link();
    const response = await get(3);
    expect(response.json()).toMatchObject({ state: 'none', total: 0, achievements: [] });
    expect(await game(3)).toMatchObject({ achievementsUnlocked: 0, achievementsTotal: 0 });
  });

  it('answers private for a profile Steam refuses and keeps the counts', async () => {
    await link();
    const response = await get(5);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ state: 'private', achievements: [] });
    const stored = await game(5);
    expect(stored).toMatchObject({ achievementsUnlocked: null, achievementsTotal: null });
    expect(stored.achievementsCheckedAt).not.toBeNull();
  });

  it('answers unavailable when the schema cannot be read', async () => {
    await link();
    schemaAnswer = { status: 500, body: {} };
    const response = await get(1);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      state: 'unavailable',
      unlocked: 2,
      total: 3,
      achievements: [],
    });
    expect(await game(1)).toMatchObject({ achievementsUnlocked: 2, achievementsTotal: 3 });
  });

  it('refuses games without a Steam app id and games of other users', async () => {
    await link();
    expect((await get(7)).statusCode).toBe(404);
    expect((await get(8)).statusCode).toBe(404);
    expect((await get(99)).statusCode).toBe(404);
  });

  it('writes nothing for a read-only caller', async () => {
    await link();
    const detail = await service.details(1, 1, { readOnly: true });
    expect(detail).toMatchObject({ state: 'ok', unlocked: 2, total: 3 });
    expect(await game(1)).toMatchObject({
      achievementsUnlocked: null,
      achievementsCheckedAt: null,
      lastPlayedAt: null,
      achievementUnlocks: null,
    });
  });

  describe('with the achievements of a DLC in a group of their own', () => {
    beforeEach(() => {
      groupsAnswer = {
        status: 200,
        body: {
          response: {
            achievements: [
              { internal_name: 'A', groupid: 0 },
              { internal_name: 'B', groupid: 0 },
              { internal_name: 'C', groupid: 1 },
            ],
            groups: [
              { groupid: 0, localized_name: '', dlcappid: 0 },
              { groupid: 1, localized_name: 'Sea of Sorrow', dlcappid: 0 },
            ],
          },
        },
      };
      api.db.exec(
        "INSERT INTO videogame (id, igdb_id, steam_appid, title, game_type, parent_igdb_id) VALUES (9, 2009, NULL, 'Hollow Knight: Silksong - Sea of Sorrow', 'dlc', 2001)",
      );
      api.db.exec(
        "INSERT INTO videogame_entry (user_id, videogame_id, status, parent_id) VALUES (1, 9, 'in_progress', 1)",
      );
    });

    it('splits the base game page in sections and counts only group 0 for it', async () => {
      await link();
      const detail = (await get(1)).json();
      expect(detail).toMatchObject({ state: 'ok', unlocked: 1, total: 2 });
      expect(detail.sections).toEqual([
        { groupId: 0, name: null, gameId: null, unlocked: 1, total: 2 },
        { groupId: 1, name: 'Sea of Sorrow', gameId: 9, unlocked: 1, total: 1 },
      ]);
      expect(detail.achievements.map((a: { apiName: string }) => a.apiName)).toEqual([
        'C',
        'A',
        'B',
      ]);
      expect(await game(1)).toMatchObject({ achievementsUnlocked: 1, achievementsTotal: 2 });
      expect(await game(9)).toMatchObject({
        achievementsUnlocked: 1,
        achievementsTotal: 1,
        achievementUnlocks: [new Date((UNLOCK + 2) * 1000).toISOString().slice(0, 10)],
      });
    });

    it('answers only its own group on the page of the DLC, asking Steam about the base game', async () => {
      await link();
      const detail = (await get(9)).json();
      expect(detail).toMatchObject({ state: 'ok', unlocked: 1, total: 1 });
      expect(detail.sections).toEqual([
        { groupId: 1, name: 'Sea of Sorrow', gameId: 9, unlocked: 1, total: 1 },
      ]);
      expect(detail.achievements.map((a: { apiName: string }) => a.apiName)).toEqual(['C']);
      expect(
        calls.every(
          (url) => (url.searchParams.get('appid') ?? url.searchParams.get('gameid')) === '10',
        ),
      ).toBe(true);
    });

    it('asks for the percentages of the DLC app with its own appid when the base game lacks them', async () => {
      api.db.exec('DELETE FROM videogame_entry WHERE videogame_id = 9');
      const body = groupsAnswer.body as { response: { groups: { dlcappid: number }[] } };
      body.response.groups[1]!.dlcappid = 4394810;
      percentAnswers = {
        '10': {
          status: 200,
          body: { achievementpercentages: { achievements: [{ name: 'A', percent: 50 }] } },
        },
        '4394810': {
          status: 200,
          body: { achievementpercentages: { achievements: [{ name: 'C', percent: 2.5 }] } },
        },
      };
      await link();
      const detail = (await get(1)).json();
      const percents = Object.fromEntries(
        detail.achievements.map((a: { apiName: string; percent: number | null }) => [
          a.apiName,
          a.percent,
        ]),
      );
      expect(percents).toEqual({ A: 50, B: null, C: 2.5 });
      expect(
        calls
          .filter((url) => url.pathname.endsWith('/GetGlobalAchievementPercentagesForApp/v2/'))
          .map((url) => url.searchParams.get('gameid')),
      ).toEqual(['10', '4394810']);
    });

    it('keeps in the base game a group without a DLC app when no DLC of the library takes it', async () => {
      api.db.exec('DELETE FROM videogame_entry WHERE videogame_id = 9');
      await link();
      const detail = (await get(1)).json();
      expect(detail).toMatchObject({ unlocked: 2, total: 3 });
      expect(detail.sections[1]).toEqual({
        groupId: 1,
        name: 'Sea of Sorrow',
        gameId: null,
        unlocked: 1,
        total: 1,
      });
      expect(await game(1)).toMatchObject({ achievementsUnlocked: 2, achievementsTotal: 3 });
    });

    it('takes out of the base game a group Steam names a DLC app for, keeping its unlock days', async () => {
      api.db.exec('DELETE FROM videogame_entry WHERE videogame_id = 9');
      const body = groupsAnswer.body as { response: { groups: { dlcappid: number }[] } };
      body.response.groups[1]!.dlcappid = 4394810;
      await link();
      expect((await get(1)).json()).toMatchObject({ unlocked: 1, total: 2 });
      expect(await game(1)).toMatchObject({
        achievementsUnlocked: 1,
        achievementsTotal: 2,
        achievementUnlocks: [
          new Date(UNLOCK * 1000).toISOString().slice(0, 10),
          new Date((UNLOCK + 2) * 1000).toISOString().slice(0, 10),
        ],
      });
    });

    it('shows every group of a game whose groups are not DLC and counts them all', async () => {
      api.db.exec('DELETE FROM videogame_entry WHERE videogame_id = 9');
      groupsAnswer = {
        status: 200,
        body: {
          response: {
            achievements: [
              { internal_name: 'A', groupid: 1 },
              { internal_name: 'B', groupid: 1 },
              { internal_name: 'C', groupid: 2 },
            ],
            groups: [
              { groupid: 0, localized_name: '', dlcappid: 0 },
              { groupid: 1, localized_name: 'Cooperative', dlcappid: 0 },
              { groupid: 2, localized_name: 'Single Player', dlcappid: 0 },
            ],
          },
        },
      };
      await link();
      const detail = (await get(1)).json();
      expect(detail).toMatchObject({ state: 'ok', unlocked: 2, total: 3 });
      expect(detail.sections.map((section: { name: string }) => section.name)).toEqual([
        'Cooperative',
        'Single Player',
      ]);
    });

    it('matches the groups in English and names them in the language of the page', async () => {
      await link();
      await api.app.inject({ method: 'PATCH', url: '/api/settings', payload: { language: 'es' } });
      await get(1);
      expect(
        calls
          .filter((url) => url.pathname.endsWith('/GetGameAchievements/v1/'))
          .map((url) => url.searchParams.get('language')),
      ).toEqual(['spanish', 'english']);
      expect(await game(9)).toMatchObject({ achievementsTotal: 1 });
    });

    it('answers unavailable on the page of a DLC when Steam does not say the groups', async () => {
      groupsAnswer = { status: 500, body: {} };
      await link();
      expect((await get(9)).json()).toMatchObject({ state: 'unavailable', sections: [] });
    });

    it('shows one section and stores nothing when Steam does not say the groups', async () => {
      groupsAnswer = { status: 500, body: {} };
      await link();
      const detail = (await get(1)).json();
      expect(detail).toMatchObject({ state: 'ok', unlocked: 2, total: 3 });
      expect(detail.sections).toHaveLength(1);
      expect(await game(1)).toMatchObject({ achievementsTotal: null });
    });
  });
});
