import { describe, expect, it } from 'vitest';
import { buildLibrary, englishMessages, renderStats } from '../src/index.js';
import { book, game, input, movie, season, series } from './support.js';

const library = (overrides = {}) =>
  buildLibrary(
    input({
      movies: [
        movie({
          id: 1,
          status: 'completed',
          finishedAt: '2025-03-05',
          runtime: 120,
          rewatches: [{ startedAt: null, finishedAt: '2026-01-01' }],
        }),
        movie({ id: 2, status: 'completed', finishedAt: '2025-04-05' }),
      ],
      series: [series({ id: 1, episodeRuntime: 30 })],
      seasons: [
        season({
          id: 1,
          seriesId: 1,
          number: 1,
          status: 'completed',
          finishedAt: '2024-05-01',
          watchedCount: 4,
        }),
      ],
      videogames: [
        game({ id: 1, status: 'completed', finishedAt: '2026-02-01', timeSpentMinutes: 600 }),
      ],
      books: [book({ id: 1, status: 'completed', finishedAt: '2026-03-01' })],
      ...overrides,
    }),
    englishMessages,
  );

describe('time spent on the public pages', () => {
  it('puts the computed and typed minutes on each entry', () => {
    const built = library();
    expect(built.movies.map((entry) => entry.timeSpent)).toEqual([
      { minutes: 240, byYear: { '2025': 120, '2026': 120 } },
      null,
    ]);
    expect(built.seasons[0]?.timeSpent).toEqual({ minutes: 120, byYear: { '2024': 120 } });
    expect(built.videogames[0]?.timeSpent).toEqual({ minutes: 600, byYear: { '2026': 600 } });
    expect(built.books[0]?.timeSpent).toBeNull();
  });

  it('reads the catalog and the watches of a season', () => {
    const built = library({
      series: [series({ id: 1 })],
      seasons: [season({ id: 1, seriesId: 1, number: 1, status: 'in_progress' })],
      seasonEpisodes: [
        {
          seasonId: 1,
          source: 'tmdb',
          fetchedAt: '2026-01-01T00:00:00.000Z',
          complete: true,
          episodes: [1, 2].map((number) => ({
            number,
            title: null,
            airDate: null,
            runtime: 40,
            tmdbId: number,
            overview: null,
            stillPath: null,
          })),
        },
      ],
      episodeWatches: [
        {
          seriesId: 1,
          watched: { '1': [{ startedAt: null, finishedAt: '2026-05-01' }], '2': [] },
          skipped: [],
        },
      ],
    });
    expect(built.seasons[0]?.timeSpent).toEqual({ minutes: 80, byYear: { '2026': 40 } });
  });

  it('shows the hours per type and per year, and the finished ones missing hours', () => {
    const html = renderStats(library());
    expect(html).toContain('Time spent');
    expect(html).toContain('Hours per year');
    expect(html).toContain('16.0 h');
    expect(html).toContain('4.0 h');
    expect(html).toContain('10.0 h');
    expect(html).toContain('1 completed game or book without hours');
  });

  it('shows a year block with only that year', () => {
    const html = renderStats(library());
    const block = html.slice(html.indexOf('data-stats-year="2026"'));
    expect(block).toContain('12.0 h');
    expect(block).toContain('1 completed game or book without hours');
  });

  it('places the Steam hours of a game by the year its snapshots rose in, with the same total', () => {
    const steam = {
      videogames: [
        game({ id: 1, status: 'completed', finishedAt: '2026-02-01', timeSpentMinutes: 600 }),
        game({ id: 2, status: 'in_progress', timeSpentMinutes: 900 }),
        game({ id: 3, status: 'completed', finishedAt: '2025-06-01', timeSpentMinutes: 120 }),
      ],
      playtime: [
        { videogameId: 2, month: '2025-11', minutes: 300 },
        { videogameId: 2, month: '2025-12', minutes: 420 },
        { videogameId: 2, month: '2026-03', minutes: 900 },
        { videogameId: 3, month: '2025-12', minutes: 60 },
        { videogameId: 3, month: '2026-01', minutes: 120 },
      ],
    };
    const built = library(steam);
    expect(built.videogames.map((entry) => entry.timeSpent)).toEqual([
      { minutes: 600, byYear: { '2026': 600 } },
      { minutes: 900, byYear: { '2025': 120, '2026': 480 } },
      { minutes: 120, byYear: { '2025': 60, '2026': 60 } },
    ]);
    const html = renderStats(built);
    const allTime = html.slice(0, html.indexOf('data-stats-year="2026"'));
    expect(allTime).toContain('33.0 h');
    expect(allTime).toContain('27.0 h');
    const block = html.slice(html.indexOf('data-stats-year="2026"'));
    expect(block).toContain('21.0 h');
    expect(block).toContain('19.0 h');
    expect(block).toContain('1 completed game or book without hours');
  });

  it('places the hours of games and books with time entries in the years of their days', () => {
    const built = library({
      videogames: [
        game({ id: 1, status: 'completed', finishedAt: '2026-02-01', timeSpentMinutes: 180 }),
        game({ id: 2, status: 'in_progress', timeSpentMinutes: 900 }),
      ],
      books: [book({ id: 7, status: 'in_progress', timeSpentMinutes: 90 })],
      playtime: [
        { videogameId: 2, month: '2026-01', minutes: 600 },
        { videogameId: 2, month: '2026-02', minutes: 900 },
      ],
      timeEntries: [
        { id: 1, kind: 'videogame', itemId: 1, date: '2025-12-30', minutes: 120 },
        { id: 2, kind: 'videogame', itemId: 1, date: '2026-01-02', minutes: 60 },
        { id: 3, kind: 'videogame', itemId: 2, date: '2024-08-01', minutes: 500 },
        { id: 4, kind: 'book', itemId: 7, date: '2025-05-05', minutes: 90 },
        { id: 5, kind: 'book', itemId: 2, date: '2023-01-01', minutes: 30 },
      ],
    });
    expect(built.videogames.map((entry) => entry.timeSpent)).toEqual([
      { minutes: 180, byYear: { '2025': 120, '2026': 60 } },
      { minutes: 900, byYear: { '2024': 500, '2026': 300 } },
    ]);
    expect(built.books.map((entry) => entry.timeSpent)).toEqual([
      { minutes: 90, byYear: { '2025': 90 } },
    ]);
    expect(JSON.stringify(built)).not.toContain('2024-08-01');
  });

  it('leaves the year blocks as they were without Steam snapshots', () => {
    const html = renderStats(
      library({ videogames: [game({ id: 2, status: 'in_progress', timeSpentMinutes: 900 })] }),
    );
    const block = html.slice(html.indexOf('data-stats-year="2026"'));
    expect(block).toContain('2.0 h');
    expect(block).not.toContain('15.0 h');
  });

  it('leaves the section out when there is no data', () => {
    const html = renderStats(library({ movies: [], seasons: [], videogames: [], books: [] }));
    expect(html).not.toContain('Time spent');
  });
});
