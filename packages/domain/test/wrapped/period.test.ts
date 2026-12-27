import { describe, expect, it } from 'vitest';
import {
  computeWrapped,
  isWrappedAvailable,
  isWrappedInProgress,
  wrappedAsOf,
  wrappedCards,
  wrappedPeriodOf,
} from '../../src/index.js';
import { library, movie } from './fixtures.js';

describe('wrappedPeriodOf', () => {
  it('runs from January 1 to December 31 of its year', () => {
    expect(wrappedPeriodOf(2026)).toEqual({ year: 2026, start: '2026-01-01', end: '2026-12-31' });
  });
});

describe('isWrappedAvailable', () => {
  it('opens on November 20 of its year and stays open', () => {
    expect(isWrappedAvailable(2026, '2026-11-19')).toBe(false);
    expect(isWrappedAvailable(2026, '2026-11-20')).toBe(true);
    expect(isWrappedAvailable(2026, '2026-12-31')).toBe(true);
    expect(isWrappedAvailable(2026, '2027-01-01')).toBe(true);
    expect(isWrappedAvailable(2027, '2027-01-31')).toBe(false);
    expect(isWrappedAvailable(2025, '2026-06-01')).toBe(true);
  });
});

describe('a summary told while its year is running', () => {
  const summary = computeWrapped(
    library({ movies: [movie(1, { finishedAt: '2027-03-01' })] }),
    wrappedPeriodOf(2027),
  );

  it('runs up to and including December 31', () => {
    expect(isWrappedInProgress(2027, '2027-12-31')).toBe(true);
    expect(isWrappedInProgress(2027, '2028-01-01')).toBe(false);
  });

  it('is marked and counts the days elapsed', () => {
    const early = wrappedAsOf(summary, '2027-11-20');
    expect(early.inProgress).toBe(true);
    expect(early.calendar.days).toBe(324);
    expect(wrappedCards(early)[0]).toMatchObject({ kind: 'intro', inProgress: true });
    expect(wrappedAsOf(summary, '2027-12-31').calendar.days).toBe(365);
  });

  it('is told as a whole year from January 1', () => {
    const closed = wrappedAsOf(summary, '2028-01-01');
    expect(closed.inProgress).toBe(false);
    expect(closed.calendar.days).toBe(365);
  });
});
