import { describe, expect, it } from 'vitest';
import { isAnime, offersFillerSkip, seasonAnimeSubject, type AnimeSubject } from '../src/index.js';

const title = (overrides: Partial<AnimeSubject> = {}): AnimeSubject => ({
  animeOverride: null,
  tags: [],
  genres: ['Animación'],
  originalLanguage: 'en',
  ...overrides,
});

const frieren = title({ genres: ['Animación', 'Drama'], originalLanguage: 'ja' });
const lordOfMysteries = title({ originalLanguage: 'zh', tags: ['Anime'] });

describe('isAnime', () => {
  it('takes a Japanese animation for anime', () => {
    expect(isAnime(frieren)).toBe(true);
    expect(isAnime(title({ genres: ['Animation'], originalLanguage: 'ja' }))).toBe(true);
  });

  it('leaves other animation out', () => {
    expect(isAnime(title({ genres: ['Animación', 'Comedia'] }))).toBe(false);
    expect(isAnime(title({ genres: ['Animation', 'Family'] }))).toBe(false);
  });

  it('leaves Japanese live action out', () => {
    expect(isAnime(title({ genres: ['Drama'], originalLanguage: 'ja' }))).toBe(false);
  });

  it('takes the anime tag or genre whatever the language', () => {
    expect(isAnime(lordOfMysteries)).toBe(true);
    expect(isAnime(title({ genres: ['Anime'], originalLanguage: null }))).toBe(true);
  });

  it('lets the user answer win both ways', () => {
    expect(isAnime({ ...lordOfMysteries, animeOverride: false })).toBe(false);
    expect(isAnime({ ...frieren, animeOverride: false })).toBe(false);
    expect(isAnime(title({ genres: ['Drama'], animeOverride: true }))).toBe(true);
  });

  it('does not guess for an unknown language', () => {
    expect(isAnime(title({ originalLanguage: null }))).toBe(false);
  });
});

describe('seasonAnimeSubject', () => {
  it('inherits the answer, tags, genres and language of the series', () => {
    expect(isAnime(seasonAnimeSubject({ tags: [] }, frieren))).toBe(true);
    expect(isAnime(seasonAnimeSubject({ tags: [] }, lordOfMysteries))).toBe(true);
    expect(isAnime(seasonAnimeSubject({ tags: ['anime'] }, title()))).toBe(true);
    expect(
      isAnime(seasonAnimeSubject({ tags: ['anime'] }, { ...frieren, animeOverride: false })),
    ).toBe(false);
    expect(isAnime(seasonAnimeSubject({ tags: [] }, undefined))).toBe(false);
  });
});

describe('offersFillerSkip', () => {
  it('offers it for anime', () => {
    expect(offersFillerSkip(frieren)).toBe(true);
    expect(offersFillerSkip(lordOfMysteries)).toBe(true);
  });

  it('keeps offering it for animation of a still unknown language', () => {
    expect(offersFillerSkip(title({ originalLanguage: null }))).toBe(true);
    expect(offersFillerSkip(title({ genres: ['Drama'], originalLanguage: null }))).toBe(false);
  });

  it('hides it for other animation and when the user says it is not anime', () => {
    expect(offersFillerSkip(title())).toBe(false);
    expect(offersFillerSkip(title({ originalLanguage: null, animeOverride: false }))).toBe(false);
  });
});
