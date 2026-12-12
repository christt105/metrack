import { describe, expect, it } from 'vitest';
import { buildLibrary, englishMessages, renderDetail, spanishMessages } from '../src/index.js';
import { book, game, input, movie } from './support.js';

const REPEATED = {
  status: 'completed' as const,
  finishedAt: '2026-06-01',
  rewatches: [{ startedAt: null, finishedAt: '2026-07-04' }],
};

const data = () =>
  input({
    movies: [movie({ id: 1, ...REPEATED })],
    videogames: [game({ id: 1, ...REPEATED })],
    books: [book({ id: 1, ...REPEATED })],
  });

describe('the name of repeated viewings on a public page', () => {
  it.each([
    ['movie', 'Rewatches:'],
    ['videogame', 'Playthroughs:'],
    ['book', 'Readings:'],
  ] as const)('is chosen by the kind in English: %s', (kind, label) => {
    const page = renderDetail(buildLibrary(data(), englishMessages), kind, 1) as string;
    expect(page).toContain(label);
  });

  it.each([
    ['movie', 'Revisionados:'],
    ['videogame', 'Partidas:'],
    ['book', 'Lecturas:'],
  ] as const)('is chosen by the kind in Spanish: %s', (kind, label) => {
    const page = renderDetail(buildLibrary(data(), spanishMessages), kind, 1) as string;
    expect(page).toContain(label);
  });
});
