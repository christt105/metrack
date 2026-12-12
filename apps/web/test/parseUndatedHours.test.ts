import { describe, expect, it } from 'vitest';
import { parseUndatedHours } from '../src/logic/parseUndatedHours';

describe('parseUndatedHours', () => {
  it('reads the entry formats', () => {
    expect(parseUndatedHours('1.5')).toBe(90);
    expect(parseUndatedHours('1:30')).toBe(90);
    expect(parseUndatedHours('2h')).toBe(120);
    expect(parseUndatedHours('45m')).toBe(45);
  });

  it('gives zero for blank or zero', () => {
    expect(parseUndatedHours('')).toBe(0);
    expect(parseUndatedHours('  ')).toBe(0);
    expect(parseUndatedHours('0')).toBe(0);
    expect(parseUndatedHours('0:00')).toBe(0);
  });

  it('rejects anything else', () => {
    expect(parseUndatedHours('lots')).toBeUndefined();
    expect(parseUndatedHours('-1')).toBeUndefined();
    expect(parseUndatedHours('99999999')).toBeUndefined();
  });
});
