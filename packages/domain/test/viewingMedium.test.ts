import { describe, expect, it } from 'vitest';
import { MEDIA_TYPES, pickByMedium, viewingMediumOf } from '../src/index.js';

describe('viewingMediumOf', () => {
  it('watches video, plays games and reads books', () => {
    expect(Object.fromEntries(MEDIA_TYPES.map((type) => [type, viewingMediumOf(type)]))).toEqual({
      movie: 'video',
      series: 'video',
      season: 'video',
      videogame: 'games',
      book: 'books',
    });
  });

  it('picks the entry of the medium', () => {
    const table = { video: 'watch', games: 'play', books: 'read' };
    expect(pickByMedium(table, 'season')).toBe('watch');
    expect(pickByMedium(table, 'videogame')).toBe('play');
    expect(pickByMedium(table, 'book')).toBe('read');
  });
});
