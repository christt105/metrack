import { describe, expect, it } from 'vitest';
import { buildLibrary, englishMessages, renderStats } from '../src/index.js';
import { game, input, movie, season, series } from './support.js';

const done = { status: 'completed' as const, finishedAt: '2026-06-01' };

describe('the anime chart', () => {
  const library = () =>
    buildLibrary(
      input({
        movies: [
          movie({ id: 1, ...done, genres: ['Animación'], originalLanguage: 'en' }),
          movie({ id: 2, ...done, genres: ['Animación'], originalLanguage: 'ja' }),
          movie({
            id: 3,
            ...done,
            genres: ['Animación'],
            originalLanguage: 'ja',
            animeOverride: false,
          }),
          movie({ id: 4, ...done, genres: ['Animation'] }),
        ],
        series: [
          series({ id: 1, genres: ['Animación'], originalLanguage: 'ja' }),
          series({ id: 2, originalLanguage: 'zh', tags: ['anime'] }),
        ],
        seasons: [season({ id: 1, seriesId: 1, ...done }), season({ id: 2, seriesId: 2, ...done })],
        videogames: [
          game({ id: 1, ...done, genres: ['Anime'] }),
          game({ id: 2, ...done, genres: ['Animation'] }),
        ],
      }),
      englishMessages,
    );

  it('marks what counts as anime, seasons by what they inherit', () => {
    const built = library();
    expect(built.movies.map((entry) => entry.anime)).toEqual([false, true, false, false]);
    expect(built.seasons.map((entry) => entry.anime)).toEqual([true, true]);
    expect(built.videogames.map((entry) => entry.anime)).toEqual([true, false]);
  });

  it('counts them in the statistics page', () => {
    const html = renderStats(library());
    expect(html).toContain('Anime content');
    expect(html).toContain(
      '<span class="legend-label">Anime</span><span class="legend-value">50%</span>',
    );
  });
});
