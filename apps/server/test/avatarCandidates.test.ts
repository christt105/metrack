import { describe, expect, it } from 'vitest';
import { AvatarService } from '../src/avatars/AvatarService.js';
import { IgdbAvatarProvider } from '../src/avatars/IgdbAvatarProvider.js';
import { SteamGridDbAvatarProvider } from '../src/avatars/SteamGridDbAvatarProvider.js';
import { TvdbAvatarProvider } from '../src/avatars/TvdbAvatarProvider.js';
import type { FetchFn } from '../src/http/FetchFn.js';
import { IgdbClient } from '../src/providers/igdb/IgdbClient.js';
import { SteamGridDbClient } from '../src/providers/steamgriddb/SteamGridDbClient.js';
import { TvdbClient } from '../src/providers/tvdb/TvdbClient.js';
import type { SeriesRepository } from '../src/storage/repositories/SeriesRepository.js';
import type { VideogameRepository } from '../src/storage/repositories/VideogameRepository.js';
import { pathFetch } from './support/pathFetch.js';
import { tvdbFetch } from './support/tvdbFetch.js';

const ART = 'https://artworks.thetvdb.com/banners';
const SGDB = 'https://www.steamgriddb.com/api/v2';
const CDN = 'https://cdn2.steamgriddb.com/icon';

const noSeries = { findByTmdbIds: async () => [] } as unknown as SeriesRepository;

const videogames = (held?: object): VideogameRepository =>
  ({ findByIgdbId: async () => held }) as unknown as VideogameRepository;

const actor = (name: string, sort: number, image: string | null) => ({
  name,
  sort,
  image,
  peopleType: 'Actor',
});

function tvdbService(tvdb: ReturnType<typeof tvdbFetch>, series = noSeries): AvatarService {
  return new AvatarService([
    new TvdbAvatarProvider(new TvdbClient(tvdb.fetch, { apiKey: 'k' }), series),
  ]);
}

describe('TheTVDB avatar candidates', () => {
  it('lists the actors with a character image in TheTVDB order, never the actor picture', async () => {
    const tvdb = tvdbFetch({
      '/search/remoteid/1396': [{ series: { id: 81189 } }],
      '/series/81189/extended': {
        characters: [
          actor('Jesse', 3, `${ART}/jesse.jpg`),
          { ...actor('Gus', 1, null), personImgURL: `${ART}/person.jpg` },
          { ...actor('Vince', 0, `${ART}/vince.jpg`), peopleType: 'Creator' },
          actor('Skyler', 2, `${ART}/skyler.jpg`),
        ],
      },
    });
    const result = await tvdbService(tvdb).candidates({ type: 'series', externalId: 1396 });
    expect(result).toEqual({
      candidates: [
        {
          provider: 'tvdb',
          name: 'Skyler',
          url: `${ART}/skyler.jpg`,
          thumbUrl: `${ART}/skyler.jpg`,
        },
        { provider: 'tvdb', name: 'Jesse', url: `${ART}/jesse.jpg`, thumbUrl: `${ART}/jesse.jpg` },
      ],
      failures: [],
    });
  });

  it('prefers the TheTVDB id the library holds for a series', async () => {
    const tvdb = tvdbFetch({
      '/series/7/extended': { characters: [actor('A', 1, `${ART}/a.jpg`)] },
    });
    const held = { findByTmdbIds: async () => [{ tvdbId: 7 }] } as unknown as SeriesRepository;
    const result = await tvdbService(tvdb, held).candidates({ type: 'series', externalId: 1 });
    expect(result.candidates.map((c) => c.name)).toEqual(['A']);
    expect(tvdb.calls.map((c) => c.path)).not.toContain('/search/remoteid/1');
  });

  it('reads the characters of a movie', async () => {
    const tvdb = tvdbFetch({
      '/search/remoteid/603': [{ movie: { id: 169 } }],
      '/movies/169/extended': { characters: [actor('Neo', 1, `${ART}/neo.jpg`)] },
    });
    const result = await tvdbService(tvdb).candidates({ type: 'movie', externalId: 603 });
    expect(result.candidates.map((c) => c.name)).toEqual(['Neo']);
  });

  it('offers nothing for a title TheTVDB does not list, and nothing for games', async () => {
    const tvdb = tvdbFetch({ '/search/remoteid/5': [] });
    const service = tvdbService(tvdb);
    for (const type of ['movie', 'series', 'videogame'] as const) {
      expect(await service.candidates({ type, externalId: 5 })).toEqual({
        candidates: [],
        failures: [],
      });
    }
  });
});

const IGDB_ROUTES = {
  'https://id.twitch.tv/oauth2/token': { access_token: 't', expires_in: 3600 },
  'https://api.igdb.com/v4/characters': [
    {
      id: 1,
      name: 'Kratos',
      mug_shot: { url: '//images.igdb.com/igdb/image/upload/t_thumb/k.jpg' },
    },
    { id: 2, name: 'Nobody' },
  ],
  'https://api.igdb.com/v4/games': [
    { id: 9, name: 'God of War', external_games: [{ external_game_source: 1, uid: '1593500' }] },
  ],
};

const icon = (file: string, width: number, height = width) => ({
  url: `${CDN}/${file}`,
  thumb: `${CDN}/thumb/${file}`,
  width,
  height,
  score: 0,
});

const ICON_ROUTES = {
  [`${SGDB}/games/steam/1593500`]: { data: { id: 5 } },
  [`${SGDB}/icons/game/5`]: {
    data: [
      icon('good.png', 256),
      icon('small.png', 64),
      icon('wide.png', 512, 256),
      icon('old.ico', 256),
      { ...icon('elsewhere.png', 256), url: 'https://example.test/elsewhere.png' },
    ],
  },
};

function gameService(fetch: FetchFn, held?: object): AvatarService {
  const igdb = new IgdbClient(fetch, { clientId: 'c', clientSecret: 's' });
  return new AvatarService([
    new IgdbAvatarProvider(igdb),
    new SteamGridDbAvatarProvider(new SteamGridDbClient(fetch, 'token'), videogames(held), igdb),
  ]);
}

describe('game avatar candidates', () => {
  it('lists IGDB portraits first, then the square SteamGridDB icons of its Steam app', async () => {
    const net = pathFetch({ ...IGDB_ROUTES, ...ICON_ROUTES });
    const result = await gameService(net.fetch).candidates({ type: 'videogame', externalId: 9 });
    expect(result).toEqual({
      candidates: [
        {
          provider: 'igdb',
          name: 'Kratos',
          url: 'https://images.igdb.com/igdb/image/upload/t_720p/k.jpg',
          thumbUrl: 'https://images.igdb.com/igdb/image/upload/t_cover_big/k.jpg',
        },
        {
          provider: 'steamgriddb',
          name: null,
          url: `${CDN}/good.png`,
          thumbUrl: `${CDN}/thumb/good.png`,
        },
      ],
      failures: [],
    });
    const asked = new URL(net.calls.find((url) => url.includes('/icons/game/5'))!);
    expect(Object.fromEntries(asked.searchParams)).toEqual({
      types: 'static',
      mimes: 'image/png',
      nsfw: 'false',
      humor: 'false',
    });
  });

  it('uses the game the library holds, without asking IGDB for it', async () => {
    const net = pathFetch({ ...IGDB_ROUTES, ...ICON_ROUTES });
    const held = { steamGridDbId: 5, steamAppId: null, title: 'God of War' };
    const result = await gameService(net.fetch, held).candidates({
      type: 'videogame',
      externalId: 9,
    });
    expect(result.candidates).toHaveLength(2);
    expect(net.calls.some((url) => url.startsWith('https://api.igdb.com/v4/games'))).toBe(false);
  });

  it('reports a failing provider and still offers the others', async () => {
    const net = pathFetch({ ...IGDB_ROUTES });
    const held = { steamGridDbId: 5, steamAppId: null, title: 'God of War' };
    const result = await gameService(net.fetch, held).candidates({
      type: 'videogame',
      externalId: 9,
    });
    expect(result.candidates.map((c) => c.provider)).toEqual(['igdb']);
    expect(result.failures).toEqual([{ provider: 'steamgriddb', error: expect.any(String) }]);
  });
});
