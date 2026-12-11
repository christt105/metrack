import type { Videogame } from '@metrack/domain';
import { describe, expect, it, vi } from 'vitest';
import { SteamGridDbImageProvider } from '../src/artwork/SteamGridDbImageProvider.js';
import { emptyVideogame } from '../src/media/emptyEntities.js';
import type { SteamGridDbClient } from '../src/providers/steamgriddb/SteamGridDbClient.js';

const GRID = {
  url: 'https://cdn2.steamgriddb.com/grid/a.png',
  thumb: 'https://cdn2.steamgriddb.com/thumb/a.png',
  width: 600,
  height: 900,
  score: 2,
};

function setUp(lookups: { byApp?: number | null; search?: { id: number; name: string }[] } = {}) {
  const client = {
    images: vi.fn().mockResolvedValue([GRID]),
    gameIdForSteamApp: vi.fn(() =>
      lookups.byApp === undefined
        ? Promise.reject(new Error('Request failed (404)'))
        : Promise.resolve(lookups.byApp),
    ),
    search: vi.fn().mockResolvedValue(lookups.search ?? []),
  };
  return { provider: new SteamGridDbImageProvider(client as unknown as SteamGridDbClient), client };
}

const game = (fields: Partial<Videogame>) =>
  ({ type: 'videogame', entity: { id: 1, ...emptyVideogame(), ...fields } }) as const;

describe('SteamGridDbImageProvider', () => {
  it('uses the stored SteamGridDB id without looking the game up', async () => {
    const { provider, client } = setUp();
    const covers = await provider.candidates(game({ steamGridDbId: 77, title: 'Hades' }), 'cover');
    expect(covers).toEqual([
      {
        provider: 'steamgriddb',
        url: GRID.url,
        thumbUrl: GRID.thumb,
        width: 600,
        height: 900,
        score: 2,
        language: null,
      },
    ]);
    expect(client.images).toHaveBeenCalledWith(77, 'poster');
    expect(client.gameIdForSteamApp).not.toHaveBeenCalled();
    expect(client.search).not.toHaveBeenCalled();
  });

  it('looks a game without a SteamGridDB id up by its Steam app', async () => {
    const { provider, client } = setUp({ byApp: 5452291 });
    const dlc = game({ steamAppId: '2778580', title: 'Elden Ring: Shadow of the Erdtree' });
    await provider.candidates(dlc, 'banner');
    expect(client.gameIdForSteamApp).toHaveBeenCalledWith('2778580');
    expect(client.images).toHaveBeenCalledWith(5452291, 'backdrop');
    expect(client.search).not.toHaveBeenCalled();
  });

  it('looks a game SteamGridDB does not know by its Steam app up by its name, ignoring punctuation', async () => {
    const { provider, client } = setUp({
      search: [
        { id: 1043, name: 'Hollow Knight: Silksong' },
        { id: 9001, name: 'Hollow Knight Silksong – Sea of Sorrow' },
      ],
    });
    const dlc = game({ steamAppId: '3655690', title: 'Hollow Knight: Silksong - Sea of Sorrow' });
    expect(await provider.candidates(dlc, 'cover')).toHaveLength(1);
    expect(client.search).toHaveBeenCalledWith('Hollow Knight: Silksong - Sea of Sorrow');
    expect(client.images).toHaveBeenCalledWith(9001, 'poster');
  });

  it('offers nothing when no SteamGridDB game has the same name', async () => {
    const { provider, client } = setUp({ search: [{ id: 1043, name: 'Hollow Knight: Silksong' }] });
    const dlc = game({ title: 'Hollow Knight: Silksong - Sea of Sorrow' });
    expect(await provider.candidates(dlc, 'cover')).toEqual([]);
    expect(client.gameIdForSteamApp).not.toHaveBeenCalled();
    expect(client.images).not.toHaveBeenCalled();
  });

  it('lets a failed search reach the picker as a failure', async () => {
    const { provider, client } = setUp();
    client.search.mockRejectedValue(new Error('Request failed (503)'));
    await expect(provider.candidates(game({ title: 'Hades' }), 'cover')).rejects.toThrow('503');
  });
});
