import { describe, expect, it } from 'vitest';
import { isPublished } from '../src/publicPage/isPublished.js';
import { isSeriesPublished } from '../src/publicPage/isSeriesPublished.js';

const shown = { pendingReview: false };
const pending = { pendingReview: true };

describe('isPublished', () => {
  it('shows an item unless it is pending review', () => {
    expect(isPublished(shown)).toBe(true);
    expect(isPublished(pending)).toBe(false);
  });
});

describe('isSeriesPublished', () => {
  it('shows a series with no seasons or with at least one shown season', () => {
    expect(isSeriesPublished([])).toBe(true);
    expect(isSeriesPublished([pending, shown])).toBe(true);
  });

  it('hides a series whose seasons are all pending review', () => {
    expect(isSeriesPublished([pending, pending])).toBe(false);
  });
});
