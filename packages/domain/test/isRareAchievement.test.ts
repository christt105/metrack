import { describe, expect, it } from 'vitest';
import { isRareAchievement } from '../src/isRareAchievement.js';

describe('isRareAchievement', () => {
  it('is rare only below ten percent', () => {
    expect(isRareAchievement({ percent: 9.9 })).toBe(true);
    expect(isRareAchievement({ percent: 10 })).toBe(false);
    expect(isRareAchievement({ percent: 0 })).toBe(true);
  });

  it('is not rare without a percentage', () => {
    expect(isRareAchievement({ percent: null })).toBe(false);
  });
});
