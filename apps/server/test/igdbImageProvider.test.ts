import { describe, expect, it, vi } from 'vitest';
import { IgdbImageProvider } from '../src/artwork/IgdbImageProvider.js';
import { emptyBook, emptyVideogame } from '../src/media/emptyEntities.js';
import type { IgdbClient } from '../src/providers/igdb/IgdbClient.js';
import type { IgdbGameImages } from '../src/providers/igdb/IgdbGameImages.js';

const IGDB = 'https://images.igdb.com/igdb/image/upload';
const game = (igdbId: number | null) =>
  ({ type: 'videogame', entity: { id: 1, ...emptyVideogame(), igdbId } }) as const;

function providerWith(images: IgdbGameImages | null) {
  const client = { images: vi.fn().mockResolvedValue(images) };
  return { provider: new IgdbImageProvider(client as unknown as IgdbClient), client };
}

describe('IgdbImageProvider', () => {
  const sea: IgdbGameImages = {
    id: 381684,
    cover: {
      url: '//images.igdb.com/igdb/image/upload/t_thumb/codxhx.jpg',
      width: 1200,
      height: 1600,
    },
    artworks: [
      { url: '//images.igdb.com/igdb/image/upload/t_thumb/ar1.jpg', width: 3840, height: 2160 },
    ],
    screenshots: [{ url: '//images.igdb.com/igdb/image/upload/t_thumb/sc16xc9.jpg' }],
  };

  it('offers the IGDB cover of the game', async () => {
    const { provider, client } = providerWith(sea);
    expect(await provider.candidates(game(381684), 'cover')).toEqual([
      {
        provider: 'igdb',
        url: `${IGDB}/t_1080p/codxhx.jpg`,
        thumbUrl: `${IGDB}/t_cover_big/codxhx.jpg`,
        width: 1200,
        height: 1600,
        score: null,
        language: null,
      },
    ]);
    expect(client.images).toHaveBeenCalledWith(381684);
  });

  it('offers the key art and then the screenshots as banners', async () => {
    const { provider } = providerWith(sea);
    const banners = await provider.candidates(game(381684), 'banner');
    expect(
      banners.map((candidate) => [candidate.url, candidate.thumbUrl, candidate.width]),
    ).toEqual([
      [`${IGDB}/t_1080p/ar1.jpg`, `${IGDB}/t_screenshot_med/ar1.jpg`, 3840],
      [`${IGDB}/t_1080p/sc16xc9.jpg`, `${IGDB}/t_screenshot_med/sc16xc9.jpg`, null],
    ]);
  });

  it('offers nothing without an IGDB id, for a game IGDB does not know or for other types', async () => {
    const { provider, client } = providerWith(null);
    expect(await provider.candidates(game(null), 'cover')).toEqual([]);
    expect(client.images).not.toHaveBeenCalled();
    expect(await provider.candidates(game(5), 'cover')).toEqual([]);
    expect(provider.supports('book', 'cover')).toBe(false);
    const book = { type: 'book', entity: { id: 1, ...emptyBook() } } as const;
    expect(await provider.candidates(book, 'cover')).toEqual([]);
  });

  it('owns https IGDB image urls only', () => {
    const { provider } = providerWith(null);
    expect(provider.owns(`${IGDB}/t_1080p/codxhx.jpg`)).toBe(true);
    expect(provider.owns('http://images.igdb.com/igdb/image/upload/t_1080p/a.jpg')).toBe(false);
    expect(provider.owns('https://images.igdb.com.evil.example/a.jpg')).toBe(false);
    expect(provider.owns('not a url')).toBe(false);
  });
});
