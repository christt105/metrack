import { describe, expect, it } from 'vitest';
import { buildLibrary, englishMessages, renderDetail, renderHome } from '../src/index.js';
import type { PublicEntry } from '../src/PublicEntry.js';
import { shareDescription } from '../src/shareDescription.js';
import { book, game, input, movie } from './support.js';

const library = buildLibrary(
  input({
    videogames: [
      game({
        id: 1,
        title: 'Played',
        status: 'completed',
        finishedAt: '2026-02-01',
        timeSpentMinutes: 90,
      }),
      game({ id: 2, title: 'Untracked', status: 'completed', finishedAt: '2026-02-02' }),
      game({
        id: 3,
        title: 'Zero',
        status: 'completed',
        finishedAt: '2026-02-03',
        timeSpentMinutes: 0,
      }),
    ],
    books: [
      book({
        id: 1,
        title: 'Read',
        status: 'completed',
        finishedAt: '2026-03-01',
        timeSpentMinutes: 600,
      }),
    ],
    movies: [
      movie({ id: 1, title: 'Film', status: 'completed', finishedAt: '2026-01-01', runtime: 120 }),
    ],
  }),
  englishMessages,
);

const card = (html: string, title: string) =>
  html.split('<article class="card"').find((part) => part.includes(title)) as string;

describe('hours on the public pages', () => {
  it('shows a pill on the game and book pages', () => {
    expect(renderDetail(library, 'videogame', 1)).toContain('</svg> 1.5 h</span>');
    expect(renderDetail(library, 'book', 1)).toContain('</svg> 10.0 h</span>');
  });

  it('shows nothing without hours or for a movie', () => {
    expect(renderDetail(library, 'videogame', 2)).not.toContain(' h</span>');
    expect(renderDetail(library, 'videogame', 3)).not.toContain(' h</span>');
    expect(renderDetail(library, 'movie', 1)).not.toContain(' h</span>');
  });

  it('adds the hours to the caption of the cards that have them', () => {
    const html = renderHome(library);
    expect(card(html, 'Played')).toMatch(
      /<p class="card-caption">[^<]+ <span class="card-hours" title="Time spent">· 1\.5 h<\/span><\/p>/,
    );
    expect(card(html, 'Untracked')).not.toContain('card-hours');
    expect(card(html, 'Film')).not.toContain('card-hours');
  });

  it('adds the hours to the share description', () => {
    const entry = library.videogames[0] as PublicEntry;
    expect(shareDescription(entry, englishMessages)).toContain(' · ⏱ 1.5 h');
    expect(shareDescription(library.videogames[1] as PublicEntry, englishMessages)).not.toContain(
      '⏱',
    );
  });
});
