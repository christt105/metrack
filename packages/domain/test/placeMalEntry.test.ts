import { describe, expect, it } from 'vitest';
import {
  joinMalEntries,
  moveToOrdering,
  placeMalEntry,
  placeUnwatchedEntry,
  type MalEntry,
  type OrderedEpisode,
} from '../src/index.js';

const TODAY = '2026-06-01';

const entry = (over: Partial<MalEntry> = {}): MalEntry => ({
  malId: 1,
  title: 'Clockwork Orchard',
  movie: false,
  total: 12,
  watched: 12,
  status: 'completed',
  score: 0,
  startedOn: null,
  finishedOn: null,
  ...over,
});

/** Seasons of these lengths; every episode is `<season>00 + <number>`. */
const seasons = (...lengths: number[]): OrderedEpisode[] =>
  lengths.flatMap((length, i) =>
    Array.from({ length }, (_, n) => ({
      tmdbId: (i + 1) * 100 + n + 1,
      seasonNumber: i + 1,
      number: n + 1,
      airDate: '2020-01-01',
    })),
  );
const ids = (placed: { watched: readonly OrderedEpisode[] }) =>
  placed.watched.map(({ tmdbId }) => tmdbId);
const at = (season: number | null, offset = 0) => ({ season, offset });

describe('placeMalEntry', () => {
  it('takes the first watched episodes after the offset', () => {
    const placed = placeMalEntry(entry({ watched: 3 }), at(2, 12), seasons(5, 24), TODAY);
    expect(ids(placed)).toEqual([213, 214, 215]);
    expect(placed.left).toBeNull();
    expect(placed.parts).toEqual([{ season: 2, offset: 12, first: true, last: true }]);
  });

  it('spreads absolute numbers when the count is the whole series', () => {
    const placed = placeMalEntry(entry({ total: 9, watched: 6 }), at(null), seasons(4, 5), TODAY);
    expect(ids(placed)).toEqual([101, 102, 103, 104, 201, 202]);
    expect(placed.parts).toEqual([
      { season: 1, offset: 0, first: true, last: false },
      { season: 2, offset: 0, first: false, last: true },
    ]);
  });

  it('spreads them too when the count ends where the next entry starts, or with what has aired', () => {
    const whole = entry({ total: 9, watched: 9 });
    expect(ids(placeMalEntry(whole, at(null), seasons(4, 5, 6), TODAY, [at(3)]))).toHaveLength(9);
    const airing = seasons(4, 8).map((e) => (e.tmdbId > 205 ? { ...e, airDate: '2027-01-01' } : e));
    expect(ids(placeMalEntry(whole, at(null), airing, TODAY))).toHaveLength(9);
  });

  it('does not take a count that ends with a season as proof', () => {
    const cour = entry({ total: 12, watched: 12 });
    const none = { parts: [], watched: [], left: { count: 12, reason: 'unverified' } };
    expect(placeMalEntry(cour, at(null), seasons(12, 12, 12), TODAY)).toMatchObject(none);
    const two = placeMalEntry(entry({ total: 24, watched: 20 }), at(1), seasons(12, 12, 12), TODAY);
    expect(two).toMatchObject({ watched: [], left: { count: 20, reason: 'unverified' } });
  });

  it('leaves out an entry shorter than its season when nothing explains the rest', () => {
    const short = entry({ total: 12, watched: 12 });
    expect(placeMalEntry(short, at(1), seasons(13), TODAY)).toMatchObject({
      parts: [],
      left: { count: 12, reason: 'unverified' },
    });
    expect(ids(placeMalEntry(short, at(1), seasons(24), TODAY, [at(1, 12)]))).toHaveLength(12);
    const undated = seasons(13).map((e) => (e.number > 12 ? { ...e, airDate: null } : e));
    expect(placeMalEntry(short, at(1), undated, TODAY).watched).toEqual([]);
    const coming = seasons(24).map((e) => (e.number > 12 ? { ...e, airDate: '2027-01-01' } : e));
    expect(ids(placeMalEntry(short, at(1), coming, TODAY))).toHaveLength(12);
  });

  it('never reaches the episodes of the next entry', () => {
    const placed = placeMalEntry(entry({ total: 13, watched: 13 }), at(1), seasons(24), TODAY, [
      at(1, 12),
    ]);
    expect(placed.watched.at(-1)?.number).toBe(12);
    expect(placed.left?.count).toBe(1);
    expect(placeMalEntry(entry(), at(1), seasons(12), TODAY, [at(1)]).left?.reason).toBe(
      'unverified',
    );
  });

  it('does not let an entry past the end of its season take the next one', () => {
    const placed = placeMalEntry(entry(), at(2), seasons(24, 12), TODAY, [at(1, 24)]);
    expect(placed.watched).toHaveLength(12);
  });

  it('takes the first ones of a season whose count MyAnimeList does not know', () => {
    const airing = entry({ total: 0, watched: 5, status: 'in_progress' });
    expect(ids(placeMalEntry(airing, at(1), seasons(12), TODAY))).toHaveLength(5);
  });

  it.each([
    ['ends in the middle of a season', 7],
    ['is more than TMDB has', 30],
    ['is unknown', 0],
  ])('leaves absolute numbers out when the count %s', (_, total) => {
    const placed = placeMalEntry(entry({ total, watched: 5 }), at(null), seasons(4, 5), TODAY);
    expect(placed).toMatchObject({
      parts: [],
      watched: [],
      left: { count: 5, reason: 'unverified' },
    });
  });

  it('goes on into the next season only when the count ends where the next entry starts', () => {
    const placed = placeMalEntry(entry({ total: 9, watched: 8 }), at(1), seasons(4, 5, 5), TODAY, [
      at(3),
    ]);
    expect(ids(placed)).toEqual([101, 102, 103, 104, 201, 202, 203, 204]);
    const uneven = placeMalEntry(entry({ total: 7, watched: 5 }), at(1), seasons(4, 5), TODAY);
    expect(uneven).toMatchObject({ watched: [], left: { count: 5, reason: 'unverified' } });
  });

  it('keeps a season watched to its end and leaves out the episodes TMDB lacks', () => {
    const placed = placeMalEntry(entry({ total: 13, watched: 13 }), at(1), seasons(12), TODAY);
    expect(placed.watched).toHaveLength(12);
    expect(placed.left).toEqual({ count: 1, reason: 'missing' });
    expect(placed.parts[0]?.last).toBe(true);
    const more = placeMalEntry(entry({ total: 13, watched: 13 }), at(1), seasons(12, 9), TODAY);
    expect(more.parts[0]?.last).toBe(false);
  });

  it('leaves out an entry whose season TMDB does not have', () => {
    expect(placeMalEntry(entry(), at(3), seasons(12), TODAY).left).toEqual({
      count: 12,
      reason: 'missing',
    });
  });

  it('never uses specials', () => {
    const special = { tmdbId: 1, seasonNumber: 0, number: 1, airDate: null };
    const placed = placeMalEntry(
      entry({ total: 4, watched: 1 }),
      at(null),
      [special, ...seasons(4)],
      TODAY,
    );
    expect(ids(placed)).toEqual([101]);
  });
});

describe('placeUnwatchedEntry', () => {
  it('names the season, or the first one, and needs it to exist', () => {
    const planned = entry({ watched: 0, status: 'planned' });
    expect(placeUnwatchedEntry(planned, at(2), [1, 2]).parts[0]?.season).toBe(2);
    expect(placeUnwatchedEntry(planned, at(null), [1, 2]).parts[0]?.season).toBe(1);
    expect(placeUnwatchedEntry(planned, at(3), [1, 2])).toMatchObject({
      parts: [],
      left: { count: 0, reason: 'missing' },
    });
  });
});

describe('joinMalEntries', () => {
  const placedIn = (offset: number, over: Partial<MalEntry>) =>
    placeMalEntry(entry(over), at(1, offset), seasons(24, 10), TODAY, [at(1, 12 - offset)]);

  it('joins two parts of a season', () => {
    const second = placedIn(12, { score: 10, startedOn: '2024-05-01', finishedOn: '2024-06-01' });
    const first = placedIn(0, { score: 7, startedOn: '2023-01-01', finishedOn: '2023-02-01' });
    expect(joinMalEntries([second, first])).toEqual(
      new Map([
        [
          1,
          {
            status: 'completed',
            startedOn: '2023-01-01',
            finishedOn: '2024-06-01',
            rating: 6,
          },
        ],
      ]),
    );
  });

  it('takes the status of the last part that was started', () => {
    const done = placedIn(0, {});
    const status = (over: Partial<MalEntry>) =>
      joinMalEntries([done, placedIn(12, over)]).get(1)?.status;
    expect(status({ status: 'paused', watched: 2 })).toBe('paused');
    expect(status({ status: 'dropped', watched: 2 })).toBe('dropped');
    expect(status({ status: 'planned', watched: 0 })).toBe('completed');
  });

  it('gives a long entry its start, its finish and its status where they belong', () => {
    const long = entry({
      total: 34,
      watched: 26,
      status: 'paused',
      score: 9,
      startedOn: '2020-01-01',
    });
    const joined = joinMalEntries([placeMalEntry(long, at(null), seasons(24, 10), TODAY)]);
    expect([...joined]).toEqual([
      [1, { status: 'completed', startedOn: '2020-01-01', finishedOn: null, rating: 6 }],
      [2, { status: 'paused', startedOn: null, finishedOn: null, rating: 6 }],
    ]);
  });

  it('pauses the next season when a long entry stopped between two', () => {
    const stopped = (status: MalEntry['status']) => [
      ...joinMalEntries([
        placeMalEntry(entry({ total: 34, watched: 24, status }), at(null), seasons(24, 10), TODAY),
      ]),
    ];
    expect(stopped('dropped').map(([season, { status }]) => [season, status])).toEqual([
      [1, 'completed'],
      [2, 'dropped'],
    ]);
    expect(stopped('in_progress').map(([season]) => season)).toEqual([1]);
  });
});

describe('moveToOrdering', () => {
  it('finds the episodes by id in the group the user follows', () => {
    const placed = placeMalEntry(entry({ total: 6, watched: 6 }), at(1), seasons(6), TODAY);
    const group = seasons(6)
      .slice(0, 5)
      .map((e, i) => ({ ...e, seasonNumber: i < 3 ? 1 : 2, number: (i % 3) + 1 }));
    const moved = moveToOrdering(placed, group);
    expect(moved.watched.map((e) => `${e.seasonNumber}x${e.number}`)).toEqual([
      '1x1',
      '1x2',
      '1x3',
      '2x1',
      '2x2',
    ]);
    expect(moved.parts).toEqual([
      { season: 1, offset: 0, first: true, last: false },
      { season: 2, offset: 0, first: false, last: true },
    ]);
    expect(moved.left).toEqual({ count: 1, reason: 'missing' });
  });

  it('says so when a status has no season to go to', () => {
    const place = (status: MalEntry['status']) =>
      moveToOrdering(placeUnwatchedEntry(entry({ watched: 0, status }), at(1), [1]), []).left;
    expect(place('planned')).toBeNull();
    expect(place('paused')).toEqual({ count: 0, reason: 'unverified' });
  });
});
