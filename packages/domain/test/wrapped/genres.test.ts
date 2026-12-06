import { describe, expect, it } from 'vitest';
import { genreKey } from '../../src/wrapped/genreKey.js';

describe('genreKey', () => {
  it('joins the movie and series names of a group under one slug', () => {
    expect(genreKey('Ciencia ficción')).toBe('sci-fi-fantasy');
    expect(genreKey('Sci-Fi & Fantasy')).toBe('sci-fi-fantasy');
    expect(genreKey('War & Politics')).toBe('war-politics');
    expect(genreKey('Aventura')).toBe('action-adventure');
  });

  it('slugs every other genre the same way', () => {
    expect(genreKey('Drama')).toBe('drama');
    expect(genreKey(' Película de TV ')).toBe('pelicula-de-tv');
    expect(genreKey('アニメ')).toBe('アニメ');
  });
});
