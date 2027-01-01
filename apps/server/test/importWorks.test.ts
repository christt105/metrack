import { beforeEach, describe, expect, it } from 'vitest';
import type { ImportedWorkItem, ImportOutcome, ImportWorkMatch } from '@metrack/domain';
import type { FetchFn } from '../src/http/FetchFn.js';
import { emptyBook, emptyVideogame } from '../src/media/emptyEntities.js';
import { classifySteamGames } from '../src/steam/classifySteamGames.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { solidImage } from './support/sampleImages.js';

const GAMES = [
  { id: 100, name: 'Glass Garden', year: 2019, steam: '900' },
  { id: 101, name: 'Glass Garden: Seeds', year: 2020, type: 'DLC', parent: 100 },
];

const DAY = '2026-02-03';
const COVER = await solidImage(8, 8, 'png', { r: 1, g: 2, b: 3 });

const network = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  const body = String(init?.body);
  if (url.hostname === 'id.twitch.tv') {
    return Response.json({ access_token: 't', expires_in: 3600 });
  }
  if (url.hostname === 'api.igdb.com') {
    const id = /where id = (\d+);/.exec(body)?.[1];
    const text = /search "([^"]*)"/.exec(body)?.[1];
    return Response.json(
      GAMES.filter((game) => (id ? game.id === Number(id) : game.name.startsWith(text ?? '?'))).map(
        (game) => ({
          id: game.id,
          name: game.name,
          first_release_date: Date.UTC(game.year, 5, 1) / 1000,
          cover: { url: `//images.igdb.com/igdb/image/upload/t_thumb/co${game.id}.jpg` },
          ...(game.type ? { game_type: { type: game.type }, parent_game: game.parent } : {}),
          ...(game.steam ? { external_games: [{ external_game_source: 1, uid: game.steam }] } : {}),
        }),
      ),
    );
  }
  if (url.hostname === 'openlibrary.org') {
    if (url.pathname.startsWith('/works/')) return Response.json({});
    return Response.json({
      docs: [
        {
          key: '/works/OL1W',
          title: 'Salt Road',
          author_name: ['Ada Reed'],
          first_publish_year: 1999,
          cover_i: 5,
        },
      ],
    });
  }
  return new Response(new Uint8Array(COVER));
}) as FetchFn;

let api: TestApi;

beforeEach(async () => {
  api = await createTestApi(network);
});

const item = (over: Partial<ImportedWorkItem>): ImportedWorkItem => ({
  kind: 'game',
  key: over.externalId ?? `entry-${over.entryId}`,
  externalId: '100',
  entryId: null,
  completed: true,
  completedOn: DAY,
  ...over,
});

async function apply(...items: ImportedWorkItem[]): Promise<ImportOutcome[]> {
  const response = await api.app.inject({
    method: 'POST',
    url: '/api/import/apply',
    payload: { items },
  });
  expect(response.statusCode, response.body).toBe(200);
  return response.json<{ outcomes: ImportOutcome[] }>().outcomes;
}

async function match(query: Record<string, string>): Promise<ImportWorkMatch> {
  const response = await api.app.inject({
    method: 'GET',
    url: `/api/import/works?${new URLSearchParams(query)}`,
  });
  expect(response.statusCode, response.body).toBe(200);
  return response.json<ImportWorkMatch>();
}

const gameQuery = { kind: 'game', title: 'Glass Garden', year: '2019' };

describe('importing games and books', () => {
  it('adds a game once, with no platform and its artwork waiting', async () => {
    expect((await match(gameQuery)).pick).toMatchObject({
      certainty: 'sure',
      candidate: { externalId: '100', library: null },
    });
    const [outcome] = await apply(item({}));
    expect(outcome).toMatchObject({ result: 'imported', added: 0, changed: true });
    const [game] = await api.videogames.list();
    expect(game).toMatchObject({
      status: 'completed',
      startedAt: null,
      finishedAt: DAY,
      platforms: [],
      steamAppId: '900',
      timeSpentMinutes: null,
      rating: null,
    });
    expect((await apply(item({})))[0]?.result).toBe('skipped');
    expect(await api.videogames.list()).toHaveLength(1);

    const artwork = await api.app.inject({
      method: 'POST',
      url: '/api/import/artwork',
      payload: { books: [] },
    });
    expect(artwork.json()).toEqual({ processed: 1, games: 0 });
  });

  it.each([
    ['the base game first', ['100', '101']],
    ['the DLC first', ['101', '100']],
  ])('links a DLC to its base game with %s', async (_, ids) => {
    await apply(...ids.map((externalId) => item({ externalId })));
    const games = await api.videogames.list();
    const base = games.find((game) => game.igdbId === 100);
    expect(games.find((game) => game.igdbId === 101)?.parentId).toBe(base?.id);
  });

  it('does not add the base game of a DLC', async () => {
    await apply(item({ externalId: '101' }));
    expect(await api.videogames.list()).toMatchObject([{ igdbId: 101, parentId: null }]);
  });

  it('completes a game Steam left paused without touching what else it has', async () => {
    const steam = await api.videogames.create({
      ...emptyVideogame(),
      igdbId: 100,
      steamAppId: '900',
      title: 'Glass Garden',
      releaseDate: '2019-06-01',
      status: 'paused',
      timeSpentMinutes: 321,
      achievementsUnlocked: 2,
      achievementsTotal: 9,
      rating: 6,
      review: 'Lovely',
    });
    expect((await match(gameQuery)).pick).toMatchObject({
      certainty: 'sure',
      candidate: { entryId: steam.id, library: { status: 'paused' } },
    });
    await apply(item({ entryId: steam.id }));
    expect(await api.videogames.list()).toEqual([
      { ...steam, status: 'completed', finishedAt: DAY },
    ]);
  });

  it('is not added again by a later Steam import, which only raises its time', async () => {
    await apply(item({}));
    const library = await api.videogames.list();
    const owned = [{ appid: 900, name: 'Glass Garden', playtime_forever: 50 }];
    const { report } = classifySteamGames(owned, library, [], new Map());
    expect(report.rows).toMatchObject([{ action: 'update', status: null }]);
    const otherApp = classifySteamGames(
      [{ appid: 901, name: 'Glass Garden', playtime_forever: 50 }],
      library,
      [],
      new Map([['901', 100]]),
    );
    expect(otherApp.report.rows).toMatchObject([{ action: 'update' }]);
  });

  it('adds a book with its cover linked, then copies it', async () => {
    const query = { kind: 'book', title: 'Salt Road', year: '1999', author: 'Ada Reed' };
    expect((await match(query)).pick?.certainty).toBe('sure');
    const book = item({ kind: 'book', externalId: 'OL1W', completed: false, completedOn: null });
    const [outcome] = await apply(book);
    const linked = await api.books.get(outcome?.entryId as number);
    expect(linked).toMatchObject({ status: 'planned', authors: ['Ada Reed'] });
    expect(linked?.cover).toContain('https://covers.openlibrary.org/');
    await api.app.inject({
      method: 'POST',
      url: '/api/import/artwork',
      payload: { books: [outcome?.entryId] },
    });
    expect((await api.books.get(linked?.id as number))?.cover).toMatch(/^\/api\/images\//);
  });

  it('does not overwrite a book the library has', async () => {
    const own = await api.books.create({
      ...emptyBook(),
      title: 'Salt Road',
      authors: ['Ada Reed'],
      releaseDate: '1999-01-01',
      status: 'paused',
      review: 'Half way',
    });
    const query = { kind: 'book', title: 'Salt Road', year: '1999', author: 'Ada Reed' };
    expect((await match(query)).pick?.candidate).toMatchObject({
      entryId: own.id,
      externalId: null,
    });
    const [outcome] = await apply(item({ kind: 'book', externalId: null, entryId: own.id }));
    expect(outcome?.result).toBe('skipped');
    expect(await api.books.list()).toEqual([own]);
  });

  it('refuses a future day and an item that names nothing', async () => {
    for (const over of [
      { completedOn: '2030-01-01' },
      { externalId: null },
      { externalId: 'OL1W' },
    ]) {
      const response = await api.app.inject({
        method: 'POST',
        url: '/api/import/apply',
        payload: { items: [item(over)] },
      });
      expect(response.statusCode, JSON.stringify(over)).toBe(400);
    }
  });
});
