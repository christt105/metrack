import type { Series } from '@metrack/domain';
import { describe, expect, it } from 'vitest';
import { ArtworkService } from '../src/artwork/ArtworkService.js';
import { TmdbImageProvider } from '../src/artwork/TmdbImageProvider.js';
import { TvdbImageProvider } from '../src/artwork/TvdbImageProvider.js';
import { emptySeries } from '../src/media/emptyEntities.js';
import type { MediaEditor } from '../src/media/MediaEditor.js';
import { TmdbClient } from '../src/providers/tmdb/TmdbClient.js';
import { TvdbClient } from '../src/providers/tvdb/TvdbClient.js';
import type { ImageStore } from '../src/images/ImageStore.js';
import type { SeriesRepository } from '../src/storage/repositories/SeriesRepository.js';
import { pathFetch } from './support/pathFetch.js';
import { tvdbFetch } from './support/tvdbFetch.js';

const USER = { id: 1, name: 'Owner', email: null, role: 'owner' } as const;
const series: Series = { id: 1, ...emptySeries(), tmdbId: 1396, tvdbId: 81189 };

function service(tvdb: ReturnType<typeof tvdbFetch>): ArtworkService {
  const tmdb = pathFetch({
    'https://api.themoviedb.org/3/tv/1396/images': { posters: [{ file_path: '/a.jpg' }] },
  });
  const editor = {
    require: () => Promise.resolve(series),
    kind: () => ({ type: 'series', imageKinds: ['cover', 'banner'] }),
  } as unknown as MediaEditor;
  return new ArtworkService(
    editor,
    {} as SeriesRepository,
    [
      new TmdbImageProvider(new TmdbClient(tmdb.fetch, { apiKey: 'k', language: 'es-ES' })),
      new TvdbImageProvider(new TvdbClient(tvdb.fetch, { apiKey: 'k' })),
    ],
    {} as ImageStore,
  );
}

describe('ArtworkService with TheTVDB', () => {
  it('lists TheTVDB candidates after the TMDB ones', async () => {
    const tvdb = tvdbFetch({
      '/artwork/types': [{ id: 2, name: 'Poster', recordType: 'series' }],
      '/series/81189/artworks': {
        artworks: [{ id: 1, type: 2, image: 'https://artworks.thetvdb.com/1.jpg' }],
      },
    });
    const result = await service(tvdb).candidates('series', 1, 'cover', USER);
    expect(result.candidates.map((c) => c.provider)).toEqual(['tmdb', 'tvdb']);
    expect(result.failures).toEqual([]);
  });

  it('reports a failing TheTVDB and still returns the TMDB candidates', async () => {
    const tvdb = tvdbFetch({});
    tvdb.fail('/login', 503);
    const result = await service(tvdb).candidates('series', 1, 'cover', USER);
    expect(result.candidates.map((c) => c.provider)).toEqual(['tmdb']);
    expect(result.failures).toEqual([{ provider: 'tvdb', error: expect.any(String) }]);
  });
});
