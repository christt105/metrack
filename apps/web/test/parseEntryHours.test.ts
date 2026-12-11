import { describe, expect, it } from 'vitest';
import { parseEntryHours } from '../src/logic/parseEntryHours';

describe('parseEntryHours', () => {
  it('reads decimals, h:mm, hours and minutes, and minutes', () => {
    expect(parseEntryHours('1.5')).toBe(90);
    expect(parseEntryHours('1,5')).toBe(90);
    expect(parseEntryHours('1:30')).toBe(90);
    expect(parseEntryHours('1h 30m')).toBe(90);
    expect(parseEntryHours('1h30')).toBe(90);
    expect(parseEntryHours('2h')).toBe(120);
    expect(parseEntryHours('45m')).toBe(45);
    expect(parseEntryHours(' 90 min ')).toBe(90);
  });

  it('rejects blank, zero, negative, too many minutes and too much', () => {
    for (const bad of ['', '0', '0h', '0m', '-1', 'abc', '1h 75m', '1h 2h', '100001', '7000000m']) {
      expect(parseEntryHours(bad), bad).toBeUndefined();
    }
  });
});
