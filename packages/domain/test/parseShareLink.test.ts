import { describe, expect, it } from 'vitest';
import { firstUrl, letterboxdSearch, parseShareLink } from '../src/index.js';

describe('parseShareLink', () => {
  it.each([
    ['https://www.themoviedb.org/movie/603', 'tmdb', 'movie', '603'],
    ['https://www.themoviedb.org/movie/603-the-matrix', 'tmdb', 'movie', '603'],
    ['https://www.themoviedb.org/movie/603-the-matrix?language=es-ES', 'tmdb', 'movie', '603'],
    ['https://themoviedb.org/tv/1396-breaking-bad/', 'tmdb', 'series', '1396'],
    ['https://www.themoviedb.org/tv/1396/season/1?utm_source=share', 'tmdb', 'series', '1396'],
    ['https://www.imdb.com/title/tt0133093/', 'imdb', null, 'tt0133093'],
    ['https://www.imdb.com/title/tt0133093/?ref_=ext_shr_lnk', 'imdb', null, 'tt0133093'],
    [
      'https://m.imdb.com/title/tt0903747/?utm_source=share&utm_medium=app',
      'imdb',
      null,
      'tt0903747',
    ],
    ['https://www.imdb.com/es-es/title/tt0133093', 'imdb', null, 'tt0133093'],
    ['https://store.steampowered.com/app/620/Portal_2/', 'steam', 'videogame', '620'],
    ['https://store.steampowered.com/app/620', 'steam', 'videogame', '620'],
    [
      'https://store.steampowered.com/app/1145360/Hades/?snr=1_7_7_151_150_1&l=spanish',
      'steam',
      'videogame',
      '1145360',
    ],
    ['https://letterboxd.com/film/the-matrix/', 'letterboxd', 'movie', 'the-matrix'],
    ['https://letterboxd.com/film/dune-2021/?utm_campaign=app', 'letterboxd', 'movie', 'dune-2021'],
    [
      'https://www.igdb.com/games/the-witcher-3-wild-hunt',
      'igdb',
      'videogame',
      'the-witcher-3-wild-hunt',
    ],
    ['https://igdb.com/games/hades--1?utm_source=x', 'igdb', 'videogame', 'hades--1'],
    ['https://openlibrary.org/works/OL45804W/Fantastic_Mr_Fox', 'openlibrary', 'book', 'OL45804W'],
    [
      'https://openlibrary.org/works/OL45804W?edition=key%3A%2Fbooks%2FOL1M',
      'openlibrary',
      'book',
      'OL45804W',
    ],
  ])('reads %s', (url, provider, type, id) => {
    expect(parseShareLink(url)).toEqual({ provider, type, id });
  });

  it('finds the link among the words an Android app adds', () => {
    expect(parseShareLink('Mira esto: https://www.imdb.com/title/tt0133093/?ref_=ext.')).toEqual({
      provider: 'imdb',
      type: null,
      id: 'tt0133093',
    });
    expect(parseShareLink('Portal 2 (https://store.steampowered.com/app/620/)\nen Steam')).toEqual({
      provider: 'steam',
      type: 'videogame',
      id: '620',
    });
  });

  it.each([
    'https://themoviedb.org.evil.com/movie/603',
    'https://evilthemoviedb.org/movie/603',
    'https://evil.com/?u=themoviedb.org/movie/603',
    'https://themoviedb.org@evil.com/movie/603',
    'https://api.themoviedb.org/movie/603',
    'https://steampowered.com/app/620',
    'https://www.themoviedb.org/person/6384',
    'https://www.imdb.com/name/nm0000206/',
    'https://store.steampowered.com/sub/620',
    'https://boxd.it/2a9q',
    'https://letterboxd.com/someone/film/the-matrix/',
    'https://openlibrary.org/books/OL7353617M',
    'ftp://www.themoviedb.org/movie/603',
    'themoviedb.org/movie/603',
    'The Matrix',
    '',
  ])('does not recognize %s', (text) => {
    expect(parseShareLink(text)).toBeNull();
  });

  it('reads only the first address', () => {
    expect(parseShareLink('https://example.com https://www.themoviedb.org/movie/603')).toBeNull();
  });
});

describe('firstUrl', () => {
  it('drops the punctuation that ends the sentence', () => {
    expect(firstUrl('(ver https://example.com/a).')).toBe('https://example.com/a');
    expect(firstUrl('nada')).toBeNull();
  });
});

describe('letterboxdSearch', () => {
  it.each([
    ['the-matrix', 'the matrix', null],
    ['the-matrix-1999', 'the matrix', 1999],
    ['1917', '1917', null],
    ['blade-runner-2049', 'blade runner 2049', null],
  ])('turns %s into a search', (slug, q, year) => {
    expect(letterboxdSearch(slug, 2026)).toEqual({ q, year });
  });
});
