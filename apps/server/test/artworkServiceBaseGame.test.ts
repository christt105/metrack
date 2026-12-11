import type { ImageCandidate, Videogame } from '@metrack/domain';
import { describe, expect, it } from 'vitest';
import { ArtworkService } from '../src/artwork/ArtworkService.js';
import type { ImageProvider } from '../src/artwork/ImageProvider.js';
import type { ImageSubject } from '../src/artwork/ImageSubject.js';
import type { ImageStore } from '../src/images/ImageStore.js';
import { emptyVideogame } from '../src/media/emptyEntities.js';
import type { MediaEditor } from '../src/media/MediaEditor.js';
import type { SeriesRepository } from '../src/storage/repositories/SeriesRepository.js';

const BASE: Videogame = { id: 1, ...emptyVideogame(), title: 'Silksong' };
const DLC: Videogame = { id: 2, ...emptyVideogame(), title: 'Sea of Sorrow', parentId: 1 };

function candidate(provider: string, url: string): ImageCandidate {
  return { provider, url, thumbUrl: url, width: null, height: null, score: null, language: null };
}

function provider(
  name: string,
  offers: (game: Videogame) => ImageCandidate[] | Error,
  owns: (url: string) => boolean,
): ImageProvider {
  return {
    name,
    supports: (type) => type === 'videogame',
    candidates: (subject: ImageSubject) => {
      const offered = offers(subject.entity as Videogame);
      return offered instanceof Error ? Promise.reject(offered) : Promise.resolve(offered);
    },
    owns,
  };
}

function service(providers: ImageProvider[]): ArtworkService {
  const games = new Map([BASE, DLC].map((game) => [game.id, game]));
  const editor = {
    require: (_collection: string, id: number) => Promise.resolve(games.get(id)),
    kind: () => ({
      type: 'videogame',
      imageKinds: ['cover', 'banner'],
      repository: { get: (id: number) => Promise.resolve(games.get(id) ?? null) },
    }),
  } as unknown as MediaEditor;
  return new ArtworkService(editor, {} as SeriesRepository, providers, {} as ImageStore);
}

const user = { id: 5, role: 'normal' } as never;

describe('ArtworkService for a DLC', () => {
  it('adds the base game images once, after its own, and only those a provider can download', async () => {
    const igdb = provider(
      'igdb',
      (game) => [
        candidate('igdb', `https://igdb.test/${game.id}.jpg`),
        candidate('igdb', 'https://igdb.test/shared.jpg'),
      ],
      (url) => url.startsWith('https://igdb.test/'),
    );
    const others = provider(
      'metrack',
      (game) => [candidate('metrack', `/api/images/${game.id}`)],
      () => false,
    );
    const list = await service([igdb, others]).candidates('games', 2, 'cover', user);
    expect(list.candidates.map((c) => [c.url, c.baseGame ?? false])).toEqual([
      ['https://igdb.test/2.jpg', false],
      ['https://igdb.test/shared.jpg', false],
      ['/api/images/2', false],
      ['https://igdb.test/1.jpg', true],
    ]);
  });

  it('reports a provider that failed once, for the DLC or else for its base game', async () => {
    const down = provider(
      'steamgriddb',
      () => new Error('down'),
      () => true,
    );
    const baseOnly = provider(
      'igdb',
      (game) => (game.id === 1 ? new Error('busy') : []),
      () => true,
    );
    const list = await service([down, baseOnly]).candidates('games', 2, 'cover', user);
    expect(list.failures).toEqual([
      { provider: 'steamgriddb', error: 'down' },
      { provider: 'igdb', error: 'busy' },
    ]);
  });

  it('offers a base game only its own images', async () => {
    const igdb = provider(
      'igdb',
      (game) => [candidate('igdb', `https://igdb.test/${game.id}.jpg`)],
      () => true,
    );
    const list = await service([igdb]).candidates('games', 1, 'cover', user);
    expect(list.candidates).toEqual([candidate('igdb', 'https://igdb.test/1.jpg')]);
  });
});
