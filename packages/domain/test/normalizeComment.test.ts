import { describe, expect, it } from 'vitest';
import { COMMENT_LIMITS, normalizeComment } from '../src/index.js';

describe('normalizeComment', () => {
  it('trims, keeps line breaks and drops other control characters', () => {
    expect(normalizeComment('  a\r\nb\u0000\u0007c\td \n')).toBe('a\nbc\td');
  });

  it('refuses an empty comment and one over the limit, counting characters like the database', () => {
    expect(normalizeComment(' \n\t ')).toBeNull();
    expect(normalizeComment('😀'.repeat(COMMENT_LIMITS.characters))).not.toBeNull();
    expect(normalizeComment('x'.repeat(COMMENT_LIMITS.characters + 1))).toBeNull();
  });
});
