import { describe, expect, it } from 'vitest';
import {
  computeWrapped,
  wrappedPeriodOf,
  type TimeEntry,
  type Videogame,
  type WrappedPlaytime,
} from '../../src/index.js';
import { game, library } from './fixtures.js';

const period = wrappedPeriodOf(2026);

const steamLibrary = [
  game(1, {
    title: 'Played a lot',
    lastPlayedAt: '2026-10-01T20:00:00Z',
    timeSpentMinutes: 6000,
    genres: ['Role-playing (RPG)', 'Adventure'],
    platforms: ['PC (Microsoft Windows)', 'Linux'],
    achievementsUnlocked: 10,
    achievementsTotal: 10,
    achievementUnlocks: ['2025-01-01', '2026-02-01', '2026-02-01', '2026-09-30'],
    achievementsLastUnlockedAt: '2026-09-30',
  }),
  game(2, {
    title: 'Rated',
    lastPlayedAt: '2026-03-01T20:00:00Z',
    timeSpentMinutes: 900,
    rating: 6,
    genres: ['Adventure'],
    platforms: ['PC', 'Steam Deck'],
    achievementsUnlocked: 1,
    achievementsTotal: 20,
    achievementUnlocks: ['2026-03-01'],
  }),
  game(3, { title: 'Old', lastPlayedAt: '2024-03-01T20:00:00Z', timeSpentMinutes: 9000 }),
  game(4, { title: 'Never played', timeSpentMinutes: null }),
];

describe('computeWrapped games', () => {
  it('uses lifetime hours, flagged apart, when no snapshot covers the period', () => {
    const summary = computeWrapped(library({ videogames: steamLibrary }), period);
    expect(summary.games.playedCount).toBe(2);
    expect(summary.games.hours).toEqual({ periodMinutes: null, lifetimeMinutes: 6900 });
    expect(summary.time.games).toBeNull();
    expect(summary.time.minutes).toBe(0);
    expect(summary.games.gameOfYear).toEqual({
      item: expect.objectContaining({ id: 2 }),
      reason: 'rating',
      minutes: 900,
    });
    expect(summary.games.achievements).toBe(4);
    expect(summary.games.perfect).toEqual([
      { item: expect.objectContaining({ id: 1 }), date: '2026-09-30' },
    ]);
    expect(summary.games.genres).toEqual([
      { name: 'Adventure', count: 2 },
      { name: 'Role-playing (RPG)', count: 1 },
    ]);
    expect(summary.games.platforms).toEqual([
      { name: 'PC', count: 2 },
      { name: 'Steam Deck', count: 1 },
    ]);
    expect(summary.datedCount).toBe(2);
    expect(summary.thin).toBe(true);
  });

  it('falls back to the most lifetime hours without ratings', () => {
    const summary = computeWrapped(
      library({ videogames: steamLibrary.map((entry) => ({ ...entry, rating: null })) }),
      period,
    );
    expect(summary.games.gameOfYear).toEqual({
      item: expect.objectContaining({ id: 1 }),
      reason: 'lifetimeHours',
      minutes: 6000,
    });
  });

  it('places only the rises of the snapshots, never the first one of a game', () => {
    const playtime: WrappedPlaytime[] = [
      { videogameId: 1, month: '2025-12', minutes: 5800 },
      { videogameId: 1, month: '2026-12', minutes: 6000 },
      { videogameId: 2, month: '2026-12', minutes: 900 },
      { videogameId: 3, month: '2025-12', minutes: 9000 },
      { videogameId: 3, month: '2026-12', minutes: 9000 },
    ];
    const summary = computeWrapped(library({ videogames: steamLibrary, playtime }), period);
    expect(summary.games.hours).toEqual({ periodMinutes: 200, lifetimeMinutes: 6900 });
    expect(summary.time.games).toBe(200);
    expect(summary.time.minutes).toBe(200);
    expect(summary.games.gameOfYear).toEqual({
      item: expect.objectContaining({ id: 1 }),
      reason: 'periodHours',
      minutes: 200,
    });
    expect(summary.games.played.map((entry) => [entry.item.id, entry.periodMinutes])).toEqual([
      [1, 200],
      [2, 0],
    ]);
  });

  it('counts a game with playtime in the period as played even when Steam saw it last after it', () => {
    const playtime: WrappedPlaytime[] = [
      { videogameId: 5, month: '2025-12', minutes: 100 },
      { videogameId: 5, month: '2026-12', minutes: 400 },
    ];
    const summary = computeWrapped(
      library({
        videogames: [game(5, { lastPlayedAt: '2027-01-03T10:00:00Z', timeSpentMinutes: 450 })],
        playtime,
      }),
      period,
    );
    expect(summary.games.playedCount).toBe(1);
    expect(summary.games.hours.periodMinutes).toBe(300);
  });

  it('does not count the lifetime of a game imported in the period as played in it', () => {
    const summary = computeWrapped(
      library({
        videogames: steamLibrary,
        playtime: [{ videogameId: 1, month: '2026-11', minutes: 6000 }],
      }),
      period,
    );
    expect(summary.games.hours.periodMinutes).toBeNull();
    expect(summary.time.games).toBeNull();
  });

  it('counts the period from the rises after its first snapshot, without the month before it', () => {
    const playtime: WrappedPlaytime[] = [
      { videogameId: 1, month: '2026-12', minutes: 6000 },
      { videogameId: 1, month: '2027-01', minutes: 6300 },
      { videogameId: 1, month: '2027-12', minutes: 6500 },
      { videogameId: 1, month: '2028-01', minutes: 6600 },
      { videogameId: 2, month: '2027-03', minutes: 900 },
      { videogameId: 2, month: '2027-04', minutes: 1000 },
    ];
    const videogames = [
      game(1, { lastPlayedAt: '2027-12-20T20:00:00Z', timeSpentMinutes: 6600 }),
      game(2, { lastPlayedAt: '2027-04-10T20:00:00Z', timeSpentMinutes: 1000 }),
    ];
    const summary = computeWrapped(library({ videogames, playtime }), wrappedPeriodOf(2027));
    expect(summary.games.played.map((entry) => [entry.item.id, entry.periodMinutes])).toEqual([
      [1, 500],
      [2, 100],
    ]);
    expect(summary.time.games).toBe(600);
    expect(
      computeWrapped(library({ videogames, playtime }), wrappedPeriodOf(2028)).time.games,
    ).toBe(100);
  });

  it('places the time entries of a game by the year of their day', () => {
    const videogames = [game(6, { title: 'Switch game', timeSpentMinutes: 300 })];
    const timeEntries: TimeEntry[] = [
      { id: 1, kind: 'videogame', itemId: 6, date: '2026-01-01', minutes: 120 },
      { id: 2, kind: 'videogame', itemId: 6, date: '2026-12-31', minutes: 60 },
      { id: 3, kind: 'videogame', itemId: 6, date: '2027-01-01', minutes: 120 },
      { id: 4, kind: 'book', itemId: 6, date: '2026-05-01', minutes: 999 },
    ];
    const summary = computeWrapped(library({ videogames, timeEntries }), period);
    expect(summary.games.playedCount).toBe(1);
    expect(summary.games.hours.periodMinutes).toBe(180);
    expect(summary.time.games).toBe(180);
    expect(summary.time.books).toBe(0);
    expect(summary.games.gameOfYear).toMatchObject({ reason: 'periodHours', minutes: 180 });
    expect(
      computeWrapped(library({ videogames, timeEntries }), wrappedPeriodOf(2027)).time.games,
    ).toBe(120);
  });

  it('places the time entries of a Steam game only in what the rises leave', () => {
    const videogames = [game(1, { lastPlayedAt: '2027-03-01T20:00:00Z', timeSpentMinutes: 1100 })];
    const playtime: WrappedPlaytime[] = [
      { videogameId: 1, month: '2026-12', minutes: 1000 },
      { videogameId: 1, month: '2027-03', minutes: 1100 },
    ];
    const timeEntries: TimeEntry[] = [
      { id: 1, kind: 'videogame', itemId: 1, date: '2025-06-01', minutes: 300 },
      { id: 2, kind: 'videogame', itemId: 1, date: '2026-12-10', minutes: 200 },
    ];
    const input = library({ videogames, playtime, timeEntries });
    expect(computeWrapped(input, wrappedPeriodOf(2027)).time.games).toBe(100);
    expect(computeWrapped(input, wrappedPeriodOf(2025)).time.games).toBe(300);
    expect(computeWrapped(input, period).time.games).toBe(200);
  });

  it('never puts the rest of a game total in the year it finished', () => {
    const summary = computeWrapped(
      library({
        videogames: [
          game(1, { status: 'completed', finishedAt: '2026-05-01', timeSpentMinutes: 6000 }),
        ],
      }),
      period,
    );
    expect(summary.games.hours).toEqual({ periodMinutes: null, lifetimeMinutes: 6000 });
    expect(summary.time.games).toBeNull();
  });

  it('counts started and finished game passes', () => {
    const summary = computeWrapped(
      library({
        videogames: [
          game(1, { status: 'completed', startedAt: '2026-01-01', finishedAt: '2026-02-01' }),
          game(2, { startedAt: '2026-03-01' }),
        ],
      }),
      period,
    );
    expect(summary.games.started).toBe(2);
    expect(summary.games.finished).toEqual([
      { item: expect.objectContaining({ id: 1 }), date: '2026-02-01' },
    ]);
    expect(summary.datedCount).toBe(2);
  });
});

describe('the game of the year', () => {
  const finished = (id: number, finishedAt: string, overrides: Partial<Videogame> = {}) =>
    game(id, { status: 'completed', finishedAt, ...overrides });
  const playedOnly = game(1, {
    rating: 7,
    timeSpentMinutes: 5000,
    lastPlayedAt: '2026-12-20T20:00:00Z',
  });
  const pick = (videogames: Videogame[], playtime: WrappedPlaytime[] = []) =>
    computeWrapped(library({ videogames, playtime }), period).games.gameOfYear;

  it('prefers a game finished in the period over one only played with the same rating', () => {
    expect(pick([playedOnly, finished(2, '2026-03-03', { rating: 7 })])).toEqual({
      item: expect.objectContaining({ id: 2 }),
      reason: 'finishedRating',
      minutes: null,
    });
  });

  it('takes the best rated of several finished ones', () => {
    expect(
      pick([
        playedOnly,
        finished(2, '2026-03-03', { rating: 7 }),
        finished(3, '2026-07-18', { rating: 6 }),
      ]),
    ).toMatchObject({ item: { id: 2 }, reason: 'finishedRating' });
  });

  it('takes the games played when none finished in the period', () => {
    expect(pick([playedOnly, finished(2, '2025-03-03', { rating: 7 })])).toMatchObject({
      item: { id: 1 },
      reason: 'rating',
    });
  });

  it('takes the games played when the finished ones have no rating and no hours', () => {
    expect(pick([playedOnly, finished(2, '2026-03-03')])).toMatchObject({
      item: { id: 1 },
      reason: 'rating',
    });
  });

  it('counts a rewatch finished in the period', () => {
    const replayed = finished(2, '2024-03-03', {
      rating: 5,
      rewatches: [{ startedAt: null, finishedAt: '2026-05-01' }],
    });
    expect(pick([playedOnly, replayed])).toMatchObject({
      item: { id: 2 },
      reason: 'finishedRating',
    });
  });

  it('does not count a dropped game as finished', () => {
    const dropped = finished(2, '2026-03-03', { status: 'dropped', rating: 5 });
    expect(pick([playedOnly, dropped])).toMatchObject({ item: { id: 1 }, reason: 'rating' });
  });

  it('applies the period hours to the finished games', () => {
    const playtime: WrappedPlaytime[] = [1, 2, 3].flatMap((videogameId) => [
      { videogameId, month: '2025-12', minutes: 0 },
      { videogameId, month: '2026-12', minutes: videogameId === 1 ? 900 : videogameId * 100 },
    ]);
    expect(
      pick(
        [
          playedOnly,
          finished(2, '2026-03-03', { rating: 7, timeSpentMinutes: 200 }),
          finished(3, '2026-07-18', { rating: 6, timeSpentMinutes: 300 }),
        ],
        playtime,
      ),
    ).toEqual({ item: expect.objectContaining({ id: 3 }), reason: 'periodHours', minutes: 300 });
  });
});

describe('the last played day on the calendar', () => {
  it('counts once per game and day, not on top of a finish that day', () => {
    const summary = computeWrapped(
      library({
        videogames: [
          game(1, { lastPlayedAt: '2026-03-07T22:00:00Z' }),
          game(2, {
            status: 'completed',
            finishedAt: '2026-03-08',
            lastPlayedAt: '2026-03-08T10:00:00Z',
          }),
          game(3, { lastPlayedAt: '2027-01-02T10:00:00Z' }),
        ],
      }),
      period,
    );
    expect(summary.calendar.activeDays).toBe(2);
    expect(summary.calendar.months[2]).toEqual({ month: '2026-03', count: 2 });
    expect(summary.calendar.weekdays).toEqual([0, 0, 0, 0, 0, 1, 1]);
    expect(summary.calendar.streak).toEqual({ days: 2, start: '2026-03-07', end: '2026-03-08' });
    expect(summary.first).toMatchObject({ date: '2026-03-07', item: { id: 1 } });
    expect(summary.datedCount).toBe(2);
  });
});
