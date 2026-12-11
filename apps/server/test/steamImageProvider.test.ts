import type { Videogame } from '@metrack/domain';
import { describe, expect, it, vi } from 'vitest';
import { ArtworkService } from '../src/artwork/ArtworkService.js';
import type { ImageProvider } from '../src/artwork/ImageProvider.js';
import { SteamImageProvider } from '../src/artwork/SteamImageProvider.js';
import type { ImageStore } from '../src/images/ImageStore.js';
import { emptyBook, emptyVideogame } from '../src/media/emptyEntities.js';
import type { MediaEditor } from '../src/media/MediaEditor.js';
import type { SeriesRepository } from '../src/storage/repositories/SeriesRepository.js';

const CDN = 'https://cdn.cloudflare.steamstatic.com/steam/apps/1145360';
const game = (steamAppId: string | null) =>
  ({ type: 'videogame', entity: { id: 1, ...emptyVideogame(), steamAppId } }) as const;

describe('SteamImageProvider', () => {
  const provider: ImageProvider = new SteamImageProvider();

  it('supports only videogames', () => {
    expect(provider.supports('videogame', 'cover')).toBe(true);
    expect(provider.supports('videogame', 'banner')).toBe(true);
    expect(provider.supports('movie', 'cover')).toBe(false);
    expect(provider.supports('book', 'cover')).toBe(false);
  });

  it('offers the official library cover', async () => {
    expect(await provider.candidates(game('1145360'), 'cover', 1)).toEqual([
      {
        provider: 'steam',
        url: `${CDN}/library_600x900_2x.jpg`,
        thumbUrl: `${CDN}/library_600x900_2x.jpg`,
        width: 600,
        height: 900,
        score: null,
        language: null,
      },
    ]);
  });

  it('offers the official hero as the banner', async () => {
    const [candidate] = await provider.candidates(game('1145360'), 'banner', 1);
    expect(candidate).toMatchObject({
      url: `${CDN}/library_hero.jpg`,
      width: 1920,
      height: 620,
    });
  });

  it('offers nothing without a Steam app id or for other types', async () => {
    expect(await provider.candidates(game(null), 'cover', 1)).toEqual([]);
    const book = { type: 'book', entity: { id: 1, ...emptyBook() } } as const;
    expect(await provider.candidates(book, 'cover', 1)).toEqual([]);
  });

  it('offers nothing for a DLC or an expansion, which has no library art', async () => {
    const dlc = (fields: Partial<Videogame>) =>
      ({
        type: 'videogame',
        entity: { id: 2, ...emptyVideogame(), steamAppId: '2778580', ...fields },
      }) as const;
    expect(await provider.candidates(dlc({ gameType: 'expansion' }), 'cover', 1)).toEqual([]);
    expect(await provider.candidates(dlc({ parentId: 1 }), 'banner', 1)).toEqual([]);
  });

  it('owns https Steam CDN urls only', () => {
    expect(provider.owns(`${CDN}/library_hero.jpg`)).toBe(true);
    expect(provider.owns('http://cdn.cloudflare.steamstatic.com/a.jpg')).toBe(false);
    expect(provider.owns('https://evil.example/steamstatic.com/a.jpg')).toBe(false);
    expect(provider.owns('https://steamstatic.com.evil.example/a.jpg')).toBe(false);
    expect(provider.owns('not a url')).toBe(false);
  });

  it('is chosen through the linked path, keeping the Steam URL as the reference', async () => {
    const entity: Videogame = { id: 1, ...emptyVideogame(), steamAppId: '1145360' };
    const setImage = vi.fn().mockResolvedValue(entity);
    const editor = {
      require: () => Promise.resolve(entity),
      kind: () => ({ type: 'videogame', imageKinds: ['cover', 'banner'] }),
      setImage,
    } as unknown as MediaEditor;
    const url = `${CDN}/library_600x900_2x.jpg`;
    const reference = vi.fn().mockResolvedValue(url);
    const copyOrLinkForUser = vi.fn();
    const service = new ArtworkService(editor, {} as SeriesRepository, [provider], {
      reference,
      copyOrLinkForUser,
    } as unknown as ImageStore);
    await service.choose('games', 1, 'cover', url, { id: 5, role: 'user' } as never);
    expect(reference).toHaveBeenCalledWith(url, 'cover');
    expect(copyOrLinkForUser).not.toHaveBeenCalled();
    expect(setImage).toHaveBeenCalledWith('games', 1, 'cover', url);
  });
});
