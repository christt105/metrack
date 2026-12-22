import { describe, expect, it } from 'vitest';
import {
  activityFromEntry,
  activityFromWatches,
  communityDay,
  groupActivity,
  type ActivityRow,
  type EpisodeWatches,
} from '../src/index.js';

const TODAY = '2026-12-21';
const YESTERDAY = '2026-12-20';
const DAY_BEFORE = '2026-12-19';
const WATCHED = [{ startedAt: null, finishedAt: TODAY }];
const PLACEMENT = new Map([
  ['1', { seasonId: 10, number: 1 }],
  ['2', { seasonId: 10, number: 2 }],
  ['3', { seasonId: 10, number: null }],
  ['4', { seasonId: 11, number: 1 }],
]);

describe('recording community activity', () => {
  it('uses the Madrid calendar day across midnight and records only three days', () => {
    expect(communityDay('2026-12-20T23:30:00Z')).toBe(TODAY);
    const watched = {
      1: [
        ...WATCHED,
        { startedAt: null, finishedAt: DAY_BEFORE },
        { startedAt: null, finishedAt: '2026-12-18' },
      ],
      2: [{ startedAt: null, finishedAt: TODAY, abandonedAt: TODAY }],
      3: [{ startedAt: null, finishedAt: YESTERDAY }],
      4: [],
    };
    expect(activityFromWatches({}, watched, PLACEMENT, TODAY)).toEqual([
      { itemId: 10, kind: 'episodes', day: TODAY, value: { episodeCount: 1, episodes: [1] } },
      { itemId: 10, kind: 'episodes', day: DAY_BEFORE, value: { episodeCount: 1, episodes: [1] } },
      { itemId: 10, kind: 'episodes', day: YESTERDAY, value: { episodeCount: 1, episodes: [] } },
    ]);
  });

  it('recomputes the distinct episodes of a changed season and day and removes empty rows', () => {
    const before: EpisodeWatches = { 1: WATCHED, 2: WATCHED, 4: WATCHED };
    const after: EpisodeWatches = {
      2: [...WATCHED, { ...WATCHED[0]!, startedAt: YESTERDAY }],
      3: WATCHED,
    };
    expect(activityFromWatches(before, after, PLACEMENT, TODAY)).toEqual([
      { itemId: 10, kind: 'episodes', day: TODAY, value: { episodeCount: 2, episodes: [2] } },
      { itemId: 11, kind: 'episodes', day: TODAY, value: null },
    ]);
    expect(activityFromWatches(after, after, PLACEMENT, TODAY)).toEqual([]);
  });

  it('accepts one day ahead for viewings and rejects activity further into the future', () => {
    const tomorrow = '2026-12-22';
    const later = '2026-12-23';
    expect(
      activityFromWatches(
        {},
        {
          '1': [{ startedAt: null, finishedAt: tomorrow }],
          '2': [{ startedAt: null, finishedAt: later }],
        },
        PLACEMENT,
        TODAY,
      ),
    ).toMatchObject([{ day: tomorrow, value: { episodes: [1] } }]);
    expect(activityFromEntry(undefined, { finishedAt: tomorrow }, TODAY)).toMatchObject([
      { day: tomorrow },
    ]);
    expect(activityFromEntry(undefined, { finishedAt: later }, TODAY)).toEqual([]);
  });

  it('corrects retained activity without adding historical rows or duplicating numbered aliases', () => {
    const day = '2026-12-10';
    const viewing = [{ startedAt: null, finishedAt: day }];
    const placement = new Map(PLACEMENT).set('s1e1', { seasonId: 10, number: 1 });
    expect(activityFromWatches({}, { '1': viewing }, placement, TODAY)).toEqual([]);
    expect(
      activityFromWatches({ '1': viewing }, { s1e1: viewing, '1': viewing }, placement, TODAY),
    ).toEqual([]);
    expect(
      activityFromWatches({ '1': viewing, '2': viewing }, { '2': viewing }, placement, TODAY),
    ).toEqual([
      {
        itemId: 10,
        kind: 'episodes',
        day,
        updateOnly: true,
        value: { episodeCount: 1, episodes: [2] },
      },
    ]);
  });

  it('records a longer window only when asked for one', () => {
    const first = '2026-12-08';
    const older = '2026-12-07';
    const watched: EpisodeWatches = {
      1: [{ startedAt: null, finishedAt: first }],
      2: [{ startedAt: null, finishedAt: older }],
    };
    const finished = {
      finishedAt: first,
      rewatches: [{ startedAt: null, finishedAt: older }],
    };
    expect(activityFromWatches({}, watched, PLACEMENT, TODAY, 14)).toEqual([
      { itemId: 10, kind: 'episodes', day: first, value: { episodeCount: 1, episodes: [1] } },
    ]);
    expect(activityFromEntry(undefined, finished, TODAY, 14)).toMatchObject([{ day: first }]);
    expect(activityFromWatches({}, watched, PLACEMENT, TODAY)).toEqual([]);
    expect(activityFromEntry(undefined, finished, TODAY)).toEqual([]);
  });

  it('tracks first finishes, rewatches, publication and clearing a review', () => {
    const pending = { finishedAt: TODAY, pendingReview: true, review: 'Excellent' };
    const published = { ...pending, pendingReview: false };
    const rewatches = [{ startedAt: null, finishedAt: YESTERDAY }];
    expect(activityFromEntry(undefined, pending, TODAY)).toMatchObject([
      { kind: 'finished', day: TODAY },
    ]);
    expect(activityFromEntry(pending, published, TODAY)).toMatchObject([
      { kind: 'reviewed', day: TODAY },
    ]);
    expect(activityFromEntry(published, { ...published, review: 'Edited' }, TODAY)).toEqual([]);
    expect(
      activityFromEntry(
        published,
        { ...published, review: '  ', finishedAt: null, rewatches },
        TODAY,
      ),
    ).toEqual([
      { kind: 'finished', day: TODAY, value: null },
      { kind: 'finished', day: YESTERDAY, value: { episodeCount: 0, episodes: [] } },
      { kind: 'reviewed', day: null, value: null },
    ]);
    expect(activityFromEntry(undefined, { finishedAt: '2025-12-21' }, TODAY)).toEqual([]);
  });
});

describe('groupActivity', () => {
  const film: ActivityRow = {
    person: { id: 1, name: 'Ana', handle: 'ana', avatar: null },
    collection: 'movie',
    itemId: 1,
    seriesId: null,
    seasonNumber: null,
    kind: 'finished',
    title: 'Dune',
    cover: null,
    day: TODAY,
    episodeCount: 0,
    episodes: [],
  };
  const season: ActivityRow = {
    ...film,
    kind: 'episodes',
    collection: 'season',
    seriesId: 1,
    itemId: 10,
    seasonNumber: 1,
    title: 'Severance',
    episodeCount: 3,
    episodes: [1, 2, 3],
  };

  it('combines actions for one title and day without combining people or different collections', () => {
    const groups = groupActivity([
      { ...film, kind: 'reviewed' },
      film,
      season,
      { ...season, seasonNumber: 2, itemId: 11, episodes: [1, 3, 5] },
      { ...season, kind: 'finished', episodeCount: 0, episodes: [] },
      { ...film, day: YESTERDAY },
      { ...film, person: { ...film.person, id: 2, handle: 'luis' } },
    ]);
    expect(groups).toHaveLength(4);
    expect(groups[0]?.actions.map(({ kind }) => kind)).toEqual(['finished', 'reviewed']);
    expect(groups[1]).toMatchObject({
      collection: 'series',
      itemId: 1,
      actions: [
        { kind: 'episodes', season: 1, range: [1, 3] },
        { kind: 'episodes', season: 2, range: null },
        { kind: 'finished', season: 1, range: null },
      ],
    });
  });
});
