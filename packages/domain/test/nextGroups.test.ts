import { describe, expect, it } from 'vitest';
import {
  classifyNextRow,
  sortNextRows,
  type NextClassificationInput,
  type NextEpisodeRow,
} from '../src/index.js';

const TODAY = '2026-12-16';

type RowPatch = Partial<Omit<NextClassificationInput['row'], 'episode'>> & {
  episode?: NextClassificationInput['row']['episode'];
};

const input = (
  patch: Partial<Omit<NextClassificationInput, 'row'>> & { row?: RowPatch } = {},
): NextClassificationInput => ({
  pinned: false,
  latestViewing: null,
  today: TODAY,
  staleAfterDays: 90,
  ...patch,
  row: {
    availability: 'ready',
    labels: [],
    lastActivityAt: '2025-12-10T10:00:00.000Z',
    episode: { airDate: null },
    ...patch.row,
  },
});

describe('classifyNextRow', () => {
  it('puts a first season watched a year ago with a new season not out yet in waiting', () => {
    const result = classifyNextRow(
      input({
        row: {
          availability: 'premieres',
          labels: ['newSeason'],
          episode: { airDate: '2027-02-01' },
        },
      }),
    );
    expect(result).toEqual({ group: 'waiting', activityOn: '2025-12-10' });
  });

  it('puts a new season that premiered a week ago in active', () => {
    const result = classifyNextRow(
      input({ row: { labels: ['newSeason'], episode: { airDate: '2026-12-09' } } }),
    );
    expect(result).toEqual({ group: 'active', activityOn: '2026-12-09' });
  });

  it('puts a new season that premiered six months ago in stale', () => {
    const result = classifyNextRow(
      input({ row: { labels: ['newSeason'], episode: { airDate: '2026-06-16' } } }),
    );
    expect(result).toEqual({ group: 'stale', activityOn: '2026-06-16' });
  });

  it('ignores the air date of a row that is not a new season', () => {
    const result = classifyNextRow(input({ row: { episode: { airDate: '2026-12-09' } } }));
    expect(result.group).toBe('stale');
    expect(result.activityOn).toBe('2025-12-10');
  });

  it('uses the latest viewing of a row without last activity', () => {
    const result = classifyNextRow(
      input({ row: { lastActivityAt: null }, latestViewing: '2026-12-01' }),
    );
    expect(result).toEqual({ group: 'active', activityOn: '2026-12-01' });
  });

  it('calls a row with no activity date at all stale', () => {
    const result = classifyNextRow(input({ row: { lastActivityAt: null } }));
    expect(result).toEqual({ group: 'stale', activityOn: null });
  });

  it('keeps a pinned stale row pinned', () => {
    expect(classifyNextRow(input({ pinned: true })).group).toBe('pinned');
  });

  it('keeps a pinned waiting row pinned', () => {
    const result = classifyNextRow(input({ pinned: true, row: { availability: 'airs' } }));
    expect(result.group).toBe('pinned');
  });

  it('never makes a row stale when the setting is null', () => {
    const result = classifyNextRow(input({ staleAfterDays: null, row: { lastActivityAt: null } }));
    expect(result.group).toBe('active');
  });

  it('counts the day exactly staleAfterDays ago as active', () => {
    const result = classifyNextRow(input({ row: { lastActivityAt: '2026-09-17T00:00:00.000Z' } }));
    expect(result.group).toBe('active');
    expect(
      classifyNextRow(input({ row: { lastActivityAt: '2026-09-16T23:59:59.000Z' } })).group,
    ).toBe('stale');
  });
});

const row = (id: number, patch: Partial<NextEpisodeRow>): NextEpisodeRow =>
  ({
    series: { id },
    availability: 'ready',
    airsOn: null,
    lastActivityAt: null,
    group: 'active',
    pinned: false,
    activityOn: null,
    ...patch,
  }) as unknown as NextEpisodeRow;

describe('sortNextRows', () => {
  it('orders by group, then by activity date, waiting rows by airsOn', () => {
    const rows = [
      row(1, { group: 'stale', activityOn: '2026-01-01' }),
      row(2, { group: 'waiting', availability: 'airs', airsOn: '2027-03-01' }),
      row(3, { group: 'active', activityOn: '2026-12-01' }),
      row(4, { group: 'pinned', activityOn: '2025-01-01' }),
      row(5, { group: 'waiting', availability: 'airs', airsOn: '2027-01-01' }),
      row(6, { group: 'active', activityOn: '2026-12-10' }),
    ];
    expect(sortNextRows(rows).map((r) => r.series.id)).toEqual([4, 6, 3, 5, 2, 1]);
  });

  it('breaks ties on the same day by the full last activity, then rows without a date go last', () => {
    const rows = [
      row(1, { activityOn: '2026-12-10', lastActivityAt: '2026-12-10T08:00:00.000Z' }),
      row(2, { activityOn: '2026-12-10', lastActivityAt: '2026-12-10T20:00:00.000Z' }),
      row(3, { activityOn: null }),
    ];
    expect(sortNextRows(rows).map((r) => r.series.id)).toEqual([2, 1, 3]);
  });
});
