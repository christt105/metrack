import { describe, expect, it } from 'vitest';
import { dismissWrappedYear, dismissedWrappedYears } from '../src/logic/wrappedNoticeStore';
import { wrappedNoticeFor } from '../src/logic/wrappedNoticeFor';
import { wrappedNoticeYear } from '../src/logic/wrappedNoticeYear';

describe('wrappedNoticeYear', () => {
  it('opens on November 20 and closes after January 31', () => {
    expect(wrappedNoticeYear('2026-11-19')).toBeNull();
    expect(wrappedNoticeYear('2026-11-20')).toBe(2026);
    expect(wrappedNoticeYear('2026-12-31')).toBe(2026);
    expect(wrappedNoticeYear('2027-01-01')).toBe(2026);
    expect(wrappedNoticeYear('2027-01-31')).toBe(2026);
    expect(wrappedNoticeYear('2027-02-01')).toBeNull();
    expect(wrappedNoticeYear('2027-06-15')).toBeNull();
  });
});

describe('wrappedNoticeFor', () => {
  it('needs the year in the window to be listed by the API and not dismissed', () => {
    expect(wrappedNoticeFor([2026, 2025], '2026-12-06', [])).toBe(2026);
    expect(wrappedNoticeFor([2025], '2026-12-06', [])).toBeNull();
    expect(wrappedNoticeFor([2026], '2026-12-06', [2026])).toBeNull();
    expect(wrappedNoticeFor([2026], '2027-03-01', [])).toBeNull();
    expect(wrappedNoticeFor([2026], '2027-01-10', [2025])).toBe(2026);
  });
});

describe('wrappedNoticeStore', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  };

  it('remembers dismissed years', () => {
    const storage = memory();
    expect(dismissedWrappedYears(storage)).toEqual([]);
    dismissWrappedYear(2026, storage);
    dismissWrappedYear(2026, storage);
    dismissWrappedYear(2027, storage);
    expect(dismissedWrappedYears(storage)).toEqual([2026, 2027]);
  });

  it('works without usable storage', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(dismissedWrappedYears(broken)).toEqual([]);
    expect(() => dismissWrappedYear(2026, broken)).not.toThrow();
  });

  it('ignores garbage in storage', () => {
    const storage = { getItem: () => '{oops' };
    expect(dismissedWrappedYears(storage)).toEqual([]);
  });
});
