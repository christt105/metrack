import { describe, expect, it } from 'vitest';
import { isWrappedAvailable, wrappedPeriodOf, wrappedYearOfDate } from '../../src/index.js';

describe('wrapped period', () => {
  it('runs from December 1 of the year before to November 30', () => {
    expect(wrappedPeriodOf(2026)).toEqual({ year: 2026, start: '2025-12-01', end: '2026-11-30' });
  });

  it('places December dates in the next summary year', () => {
    expect(wrappedYearOfDate('2025-12-01')).toBe('2026');
    expect(wrappedYearOfDate('2026-11-30')).toBe('2026');
    expect(wrappedYearOfDate('2026-12-31T23:00:00Z')).toBe('2027');
    expect(wrappedYearOfDate(null)).toBeNull();
    expect(wrappedYearOfDate('')).toBeNull();
  });

  it('is available from December 1 of its year', () => {
    expect(isWrappedAvailable(2026, '2026-11-30')).toBe(false);
    expect(isWrappedAvailable(2026, '2026-12-01')).toBe(true);
    expect(isWrappedAvailable(2025, '2026-06-01')).toBe(true);
  });
});
