import { describe, expect, it } from 'vitest';
import type { Viewing } from '@metrack/domain';
import { proposedViewingDate } from '../src/logic/proposedViewingDate';

const today = '2026-12-28';
const finish = '2023-09-15';
const undated: Viewing = { startedAt: null, finishedAt: null };
const dated: Viewing = { startedAt: null, finishedAt: '2023-05-01' };
const open: Viewing = { startedAt: '2023-05-01', finishedAt: null };
const abandoned: Viewing = { ...dated, abandonedAt: '2023-06-01' };

describe('proposedViewingDate', () => {
  it.each([
    ['no viewings', []],
    ['only an unknown date', [undated]],
    ['an unknown date and an abandoned viewing', [abandoned, undated]],
  ])('offers the season finish with %s, and today without one', (_, viewings) => {
    expect(proposedViewingDate(viewings, finish, today)).toBe(finish);
    expect(proposedViewingDate(viewings, null, today)).toBe(today);
  });

  it.each([
    ['a dated viewing', [dated]],
    ['an unknown date and a dated viewing', [undated, dated]],
    ['an open viewing', [open]],
  ])('offers today with %s', (_, viewings) => {
    expect(proposedViewingDate(viewings, finish, today)).toBe(today);
  });
});
