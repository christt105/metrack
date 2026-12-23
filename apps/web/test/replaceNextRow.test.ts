import type { NextEpisodeGroup, NextEpisodeRow } from '@metrack/domain';
import { describe, expect, it } from 'vitest';
import { replaceNextRow } from '../src/logic/replaceNextRow';

const at = (
  id: number,
  group: NextEpisodeGroup = 'active',
  activityOn: string | null = null,
): NextEpisodeRow =>
  ({ series: { id }, group, activityOn, airsOn: null, lastActivityAt: null }) as NextEpisodeRow;

const ids = (rows: NextEpisodeRow[]) => rows.map((r) => r.series.id);

describe('replaceNextRow', () => {
  it('puts a row with the latest activity first in its group and removes the old one', () => {
    const rows = [at(1, 'active', '2026-12-01'), at(2, 'active', '2026-11-01'), at(3, 'stale')];
    expect(ids(replaceNextRow(rows, 2, at(2, 'active', '2026-12-20')))).toEqual([2, 1, 3]);
  });

  it('moves the row to the group it now belongs to', () => {
    const rows = [at(1, 'pinned'), at(2, 'active'), at(3, 'stale', '2025-01-01')];
    expect(ids(replaceNextRow(rows, 3, at(3, 'active', '2026-12-20')))).toEqual([1, 3, 2]);
    expect(ids(replaceNextRow(rows, 2, at(2, 'pinned', '2026-12-20')))).toEqual([2, 1, 3]);
  });

  it('keeps the position the dates give inside the group', () => {
    const rows = [at(1, 'active', '2026-12-10'), at(2, 'active', '2026-12-01')];
    expect(ids(replaceNextRow(rows, 3, at(3, 'active', '2026-12-05')))).toEqual([1, 3, 2]);
  });

  it('removes the row when there is no replacement', () => {
    expect(ids(replaceNextRow([at(1), at(2)], 1, null))).toEqual([2]);
  });
});
