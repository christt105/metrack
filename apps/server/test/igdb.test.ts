import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createImageStore } from '../src/images/createImageStore.js';
import type { FetchFn } from '../src/http/FetchFn.js';
import { IgdbClient } from '../src/providers/igdb/IgdbClient.js';
import type { IgdbGame } from '../src/providers/igdb/IgdbGame.js';
import { igdbGameType } from '../src/providers/igdb/igdbGameType.js';
import { SteamGridDbClient } from '../src/providers/steamgriddb/SteamGridDbClient.js';
import { SqliteGameArtworkRepository } from '../src/storage/sqlite/SqliteGameArtworkRepository.js';
import { SqliteVideogameRepository } from '../src/storage/sqlite/SqliteVideogameRepository.js';
import { IgdbGameProvider } from '../src/titles/IgdbGameProvider.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import type { UserScope } from '../src/users/UserScope.js';
import { openTestDatabase } from './support/openTestDatabase.js';
import { png } from './support/sampleImages.js';
import { OWNER_SCOPE } from './support/ownerScope.js';

interface Call {
  url: string;
  method: string;
  body: string | null;
  headers: Headers;
}

const STEAM = 'https://cdn.cloudflare.steamstatic.com/steam/apps';

const hades: IgdbGame = {
  id: 113112,
  name: 'Hades',
  first_release_date: 1600300800,
  summary: 'Defy  the god\nof the dead.',
  cover: { url: '//images.igdb.com/igdb/image/upload/t_thumb/co1.jpg' },
  screenshots: [{ url: '//images.igdb.com/igdb/image/upload/t_thumb/sc1.jpg' }],
  genres: [{ name: 'Role-playing (RPG)' }, { name: 'Indie' }],
  platforms: [{ name: 'PC (Microsoft Windows)' }],
  involved_companies: [
    { developer: false, company: { name: 'Publisher' } },
    { developer: true, company: { name: 'Supergiant Games' } },
  ],
  external_games: [{ external_game_source: 1, uid: '1145360' }],
};

function igdbFetch(options: {
  games: IgdbGame[];
  files?: Record<string, Buffer>;
  expireFirstToken?: boolean;
}) {
  const calls: Call[] = [];
  let tokens = 0;
  const fetchFn = ((input: string | URL, init?: RequestInit) => {
    const url = input.toString();
    const headers = new Headers(init?.headers);
    calls.push({
      url,
      method: init?.method ?? 'GET',
      body: (init?.body as string) ?? null,
      headers,
    });
    if (url.startsWith('https://id.twitch.tv/oauth2/token')) {
      tokens += 1;
      return Promise.resolve(Response.json({ access_token: `t${tokens}`, expires_in: 3600 }));
    }
    if (url === 'https://api.igdb.com/v4/games') {
      if (options.expireFirstToken && headers.get('Authorization') === 'Bearer t1') {
        return Promise.resolve(new Response('expired', { status: 401 }));
      }
      const body = String(init?.body);
      const id = /where id = (\d+);/.exec(body)?.[1];
      return Promise.resolve(
        Response.json(id ? options.games.filter((g) => g.id === Number(id)) : options.games),
      );
    }
    if (url === 'https://www.steamgriddb.com/api/v2/games/steam/1145360') {
      return Promise.resolve(Response.json({ success: true, data: { id: 5248255 } }));
    }
    const file = options.files?.[url];
    return Promise.resolve(
      file ? new Response(new Uint8Array(file)) : new Response('missing', { status: 404 }),
    );
  }) as FetchFn;
  return { fetchFn, calls };
}

function setup(
  fetchFn: FetchFn,
  withSteamGridDb = true,
  db = openTestDatabase(),
  scope: UserScope = OWNER_SCOPE,
) {
  const games = new SqliteVideogameRepository(db, scope);
  const images = createImageStore(db, mkdtempSync(join(tmpdir(), 'metrack-igdb-')), fetchFn);
  const client = new IgdbClient(fetchFn, { clientId: 'cid', clientSecret: 'secret' });
  const steamGridDb = withSteamGridDb ? new SteamGridDbClient(fetchFn, 'sgdb') : null;
  const artwork = new SqliteGameArtworkRepository(db);
  return {
    db,
    games,
    images,
    artwork,
    client,
    steamGridDb,
    provider: new IgdbGameProvider(client, games, images, steamGridDb, artwork),
  };
}

describe('IgdbClient', () => {
  it('authenticates through Twitch, reuses the token and filters by year', async () => {
    const { fetchFn, calls } = igdbFetch({ games: [hades] });
    const client = new IgdbClient(fetchFn, { clientId: 'cid', clientSecret: 'secret' });
    await client.search('Ha"des', 2020);
    await client.search('Hades', null);
    const auth = calls.filter((c) => c.url.startsWith('https://id.twitch.tv'));
    expect(auth).toHaveLength(1);
    expect(new URL(auth[0]?.url ?? '').searchParams.get('grant_type')).toBe('client_credentials');
    const [first, second] = calls.filter((c) => c.url.startsWith('https://api.igdb.com'));
    expect(first?.method).toBe('POST');
    expect(first?.headers.get('Client-ID')).toBe('cid');
    expect(first?.headers.get('Authorization')).toBe('Bearer t1');
    expect(first?.body).toContain('search "Ha\\"des";');
    expect(first?.body).toContain(
      'first_release_date >= 1577836800 & first_release_date < 1609459200',
    );
    expect(second?.body).not.toContain('where');
  });

  it('gets a new token and retries once when IGDB answers 401', async () => {
    const { fetchFn, calls } = igdbFetch({ games: [hades], expireFirstToken: true });
    const client = new IgdbClient(fetchFn, { clientId: 'cid', clientSecret: 'secret' });
    expect(await client.game(113112)).toMatchObject({ name: 'Hades' });
    expect(calls.filter((c) => c.url.startsWith('https://id.twitch.tv'))).toHaveLength(2);
  });
});

describe('IgdbGameProvider', () => {
  it('maps search results and flags games already in the tracker', async () => {
    const { fetchFn } = igdbFetch({ games: [hades] });
    const t = setup(fetchFn);
    const before = await t.provider.search('Hades', null);
    expect(before[0]).toEqual({
      type: 'videogame',
      provider: 'igdb',
      externalId: '113112',
      title: 'Hades',
      originalTitle: null,
      year: 2020,
      overview: 'Defy the god of the dead.',
      posterUrl: 'https://images.igdb.com/igdb/image/upload/t_cover_small/co1.jpg',
      existingId: null,
    });
    const ref = await t.provider.add('113112');
    expect((await t.provider.search('Hades', null))[0]?.existingId).toBe(ref.id);
  });

  it('adds a game with its metadata, Steam artwork and SteamGridDB id', async () => {
    const { fetchFn } = igdbFetch({
      games: [hades],
      files: {
        [`${STEAM}/1145360/library_600x900_2x.jpg`]: png(600, 900, 1),
        [`${STEAM}/1145360/library_hero.jpg`]: png(1920, 620, 2),
      },
    });
    const t = setup(fetchFn);
    const ref = await t.provider.add('113112');
    expect(ref.type).toBe('videogame');
    const game = await t.games.get(ref.id);
    expect(game).toMatchObject({
      igdbId: 113112,
      steamAppId: '1145360',
      steamGridDbId: 5248255,
      title: 'Hades',
      releaseDate: '2020-09-17',
      overview: 'Defy the god of the dead.',
      genres: ['Role-playing (RPG)', 'Indie'],
      developer: 'Supergiant Games',
      platforms: [],
      status: 'planned',
    });
    expect(game?.cover).toBe(`${STEAM}/1145360/library_600x900_2x.jpg`);
    expect(game?.banner).toBe(`${STEAM}/1145360/library_hero.jpg`);
    expect(await t.images.findBySourceUrl(`${STEAM}/1145360/library_hero.jpg`)).toBeDefined();
  });

  it('falls back to the IGDB cover and screenshot when Steam has no artwork', async () => {
    const { fetchFn } = igdbFetch({
      games: [hades],
      files: {
        'https://images.igdb.com/igdb/image/upload/t_720p/co1.jpg': png(264, 374, 3),
        'https://images.igdb.com/igdb/image/upload/t_1080p/sc1.jpg': png(1280, 720, 4),
      },
    });
    const t = setup(fetchFn, false);
    const game = await t.games.get((await t.provider.add('113112')).id);
    expect(game?.cover).not.toBeNull();
    expect(game?.banner).not.toBeNull();
    expect(game?.steamGridDbId).toBeNull();
  });

  it('refuses a game already added, an unknown id and a malformed id', async () => {
    const { fetchFn } = igdbFetch({ games: [hades] });
    const t = setup(fetchFn);
    const ref = await t.provider.add('113112');
    await expect(t.provider.add('113112')).rejects.toMatchObject({
      status: 409,
      details: { existingId: ref.id },
    });
    await expect(t.provider.add('999')).rejects.toMatchObject({ status: 404 });
    await expect(t.provider.add('abc')).rejects.toMatchObject({ status: 400 });
  });

  const silksong: IgdbGame = {
    id: 115253,
    name: 'Hollow Knight: Silksong',
    game_type: { id: 0, type: 'Main Game' },
  };
  const seaOfSorrow: IgdbGame = {
    id: 400001,
    name: 'Hollow Knight: Silksong - Sea of Sorrow',
    game_type: { id: 1, type: 'DLC' },
    parent_game: 115253,
  };

  it('asks IGDB for the game type and the base game', async () => {
    const { fetchFn, calls } = igdbFetch({ games: [silksong] });
    await new IgdbClient(fetchFn, { clientId: 'cid', clientSecret: 'secret' }).game(115253);
    const body = calls.find((call) => call.url === 'https://api.igdb.com/v4/games')?.body;
    expect(body).toContain('game_type.type');
    expect(body).toContain('parent_game');
  });

  it('links a DLC added after its base game and keeps what IGDB says about it', async () => {
    const t = setup(igdbFetch({ games: [silksong, seaOfSorrow] }).fetchFn, false);
    const base = await t.provider.add('115253');
    const dlc = await t.games.get((await t.provider.add('400001')).id);
    expect(dlc).toMatchObject({ gameType: 'dlc', parentIgdbId: 115253, parentId: base.id });
    expect(await t.games.get(base.id)).toMatchObject({
      gameType: null,
      parentIgdbId: null,
      parentId: null,
    });
  });

  it('links the DLC of the library to a base game added after them', async () => {
    const t = setup(igdbFetch({ games: [silksong, seaOfSorrow] }).fetchFn, false);
    const dlc = await t.provider.add('400001');
    expect((await t.games.get(dlc.id))?.parentId).toBeNull();
    const base = await t.provider.add('115253');
    expect((await t.games.get(dlc.id))?.parentId).toBe(base.id);
    expect((await t.games.listDlcs(base.id)).map((game) => game.id)).toEqual([dlc.id]);
  });

  describe('a DLC IGDB does not flag, linked by hand by another user', () => {
    const unflagged: IgdbGame = { id: 400002, name: 'Unflagged add-on' };

    const library = () => {
      const fetchFn = igdbFetch({ games: [silksong, unflagged] }).fetchFn;
      const alice = setup(fetchFn, false);
      alice.db.exec("INSERT INTO user (id, name, created_at) VALUES (2, 'Bob', 'now')");
      return { alice, bob: setup(fetchFn, false, alice.db, new FixedUserScope(2)) };
    };

    it('links it for a user who adds it after having the base game', async () => {
      const { alice, bob } = library();
      const base = await alice.provider.add('115253');
      const dlc = await alice.provider.add('400002');
      await alice.games.update(dlc.id, { parentId: base.id });
      await alice.games.shareParent(dlc.id, base.id);
      await bob.provider.add('115253');
      const added = await bob.provider.add('400002');
      expect((await bob.games.get(added.id))?.parentId).toBe(base.id);
    });

    it('links it for a user who adds the base game after it', async () => {
      const { alice, bob } = library();
      const base = await alice.provider.add('115253');
      const dlc = await alice.provider.add('400002');
      await alice.games.update(dlc.id, { parentId: base.id });
      await alice.games.shareParent(dlc.id, base.id);
      await bob.provider.add('400002');
      expect((await bob.games.get(dlc.id))?.parentId).toBeNull();
      await bob.provider.add('115253');
      expect((await bob.games.get(dlc.id))?.parentId).toBe(base.id);
    });
  });

  it('reads the game type from its id or its name and ignores other kinds', () => {
    expect(igdbGameType({ id: 1, game_type: 1 })).toBe('dlc');
    expect(igdbGameType({ id: 1, game_type: { id: 2, type: 'Expansion' } })).toBe('expansion');
    expect(igdbGameType({ id: 1, game_type: { type: 'DLC' } })).toBe('dlc');
    expect(igdbGameType({ id: 1, game_type: { id: 4, type: 'Standalone Expansion' } })).toBeNull();
    expect(igdbGameType({ id: 1, game_type: { id: 3, type: 'Bundle' } })).toBeNull();
    expect(igdbGameType({ id: 1 })).toBeNull();
  });
});
