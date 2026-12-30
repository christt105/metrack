import { describe, expect, it } from 'vitest';
import {
  computeWrapped,
  wrappedCards,
  wrappedPeriodOf,
  wrappedYears,
  type TimeEntry,
  type WrappedPlaytime,
} from '../../src/index.js';
import { wrappedGameTime } from '../../src/wrapped/wrappedGameTime.js';
import { book, game, library, movie } from './fixtures.js';

describe('wrappedGameTime', () => {
  it('places a rise in the year of its months, never across two of them', () => {
    const playtime = [
      { month: '2026-11', minutes: 100 },
      { month: '2026-12', minutes: 150 },
      { month: '2027-02', minutes: 250 },
      { month: '2027-11', minutes: 300 },
      { month: '2028-01', minutes: 400 },
      { month: '2028-03', minutes: 450 },
      { month: '2028-12', minutes: 600 },
    ];
    expect(wrappedGameTime({ timeSpentMinutes: 1000 }, playtime, [])).toEqual({
      minutes: 1000,
      byYear: { '2026': 50, '2027': 150, '2028': 200 },
    });
  });

  it('leaves the rest of the total out of every year', () => {
    expect(
      wrappedGameTime({ timeSpentMinutes: 500 }, [{ month: '2026-12', minutes: 500 }], []),
    ).toEqual({ minutes: 500, byYear: {} });
  });
});

describe('the time of books in a period', () => {
  it('places the entries of a book by day and the rest in the year it finished', () => {
    const books = [
      book(1, { status: 'completed', finishedAt: '2026-06-01', timeSpentMinutes: 300 }),
      book(2, { status: 'completed', finishedAt: '2026-02-01', timeSpentMinutes: 90 }),
      book(3, { status: 'in_progress', timeSpentMinutes: 40 }),
    ];
    const timeEntries: TimeEntry[] = [
      { id: 1, kind: 'book', itemId: 1, date: '2026-12-05', minutes: 100 },
      { id: 2, kind: 'book', itemId: 1, date: '2027-01-02', minutes: 200 },
      { id: 3, kind: 'book', itemId: 3, date: '2026-04-01', minutes: 40 },
    ];
    const input = library({ books, timeEntries });
    expect(computeWrapped(input, wrappedPeriodOf(2026)).time.books).toBe(230);
    expect(computeWrapped(input, wrappedPeriodOf(2027)).time.books).toBe(200);
  });
});

describe('wrappedYears with time entries', () => {
  it('lists a year whose only dated thing is a game played through its time entries', () => {
    const input = library({
      videogames: [game(1, { timeSpentMinutes: 60 })],
      timeEntries: [{ id: 1, kind: 'videogame', itemId: 1, date: '2024-03-01', minutes: 60 }],
    });
    expect(wrappedYears(input, '2026-12-11')).toEqual([2024]);
  });
});

describe('a 2026 library with snapshots only from December 2026', () => {
  const playtime: WrappedPlaytime[] = [
    { videogameId: 1, month: '2026-12', minutes: 34000 },
    { videogameId: 2, month: '2026-12', minutes: 4200 },
    { videogameId: 3, month: '2026-12', minutes: 700 },
  ];
  const input = library({
    movies: [
      movie(1, { status: 'completed', finishedAt: '2026-03-05', runtime: 120, rating: 8 }),
      movie(2, { status: 'completed', finishedAt: '2026-07-14', runtime: 95 }),
    ],
    videogames: [
      game(1, {
        title: 'Long RPG',
        lastPlayedAt: '2026-11-20T21:00:00Z',
        timeSpentMinutes: 34000,
        rating: 9,
      }),
      game(2, {
        title: 'Finished',
        status: 'completed',
        startedAt: '2026-02-01',
        finishedAt: '2026-04-10',
        lastPlayedAt: '2026-04-10T19:00:00Z',
        timeSpentMinutes: 4200,
      }),
      game(3, {
        title: 'Bought in December',
        lastPlayedAt: '2026-12-08T19:00:00Z',
        timeSpentMinutes: 700,
      }),
    ],
    books: [book(1, { status: 'completed', finishedAt: '2026-08-01', timeSpentMinutes: 600 })],
    playtime,
  });

  it('keeps the 2026 game hours unknown, with the lifetime hours flagged apart', () => {
    const summary = computeWrapped(input, wrappedPeriodOf(2026));
    expect(summary.games.playedCount).toBe(3);
    expect(summary.games.hours).toEqual({ periodMinutes: null, lifetimeMinutes: 38900 });
    expect(summary.games.played.map((entry) => [entry.item.id, entry.periodMinutes])).toEqual([
      [1, null],
      [2, null],
      [3, null],
    ]);
    expect(summary.games.gameOfYear).toMatchObject({ item: { id: 2 }, reason: 'lifetimeHours' });
    expect(summary.time).toMatchObject({ minutes: 815, books: 600, games: null });
    const card = wrappedCards(summary).find((entry) => entry.kind === 'time');
    expect(card).toMatchObject({ minutes: 815, games: null, lifetimeGames: 38900 });
  });

  it('keeps them unknown once January 2027 has its snapshot', () => {
    const later = {
      ...input,
      playtime: [...playtime, { videogameId: 3, month: '2027-01', minutes: 900 }],
    };
    expect(computeWrapped(later, wrappedPeriodOf(2026)).games.hours.periodMinutes).toBeNull();
    expect(computeWrapped(later, wrappedPeriodOf(2027)).games.hours.periodMinutes).toBe(200);
  });

  it('takes a few hours logged by hand in December as all the hours of 2026', () => {
    const logged = {
      ...input,
      timeEntries: [
        { id: 1, kind: 'videogame' as const, itemId: 3, date: '2026-12-08', minutes: 120 },
      ],
    };
    const summary = computeWrapped(logged, wrappedPeriodOf(2026));
    expect(summary.games.hours.periodMinutes).toBe(120);
    expect(summary.games.gameOfYear).toMatchObject({ item: { id: 2 }, reason: 'lifetimeHours' });
  });

  it('starts the 2027 game hours with nothing placed from the first snapshots', () => {
    const summary = computeWrapped(input, wrappedPeriodOf(2027));
    expect(summary.games.hours.periodMinutes).toBeNull();
    expect(summary.time.games).toBeNull();
    expect(summary.previous?.minutes).toBe(815);
  });
});
