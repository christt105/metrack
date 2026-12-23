import { describe, expect, it } from 'vitest';
import { USER_NAME_MAX, normalizeUserName } from '../src/index.js';

describe('normalizeUserName', () => {
  it('trims the name and refuses an empty or too long one', () => {
    expect(normalizeUserName('  Ana García ')).toBe('Ana García');
    expect(normalizeUserName(` ${'x'.repeat(USER_NAME_MAX)} `)).toHaveLength(USER_NAME_MAX);
    expect(normalizeUserName('x'.repeat(USER_NAME_MAX + 1))).toBeNull();
    expect(normalizeUserName(' \t\n')).toBeNull();
  });
});
