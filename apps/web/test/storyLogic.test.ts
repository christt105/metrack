import { describe, expect, it } from 'vitest';
import { storyStep } from '../src/logic/storyStep';
import { swipeStep } from '../src/logic/swipeStep';

describe('storyStep', () => {
  it('moves inside the story', () => {
    expect(storyStep(2, 1, 5)).toBe(3);
    expect(storyStep(2, -1, 5)).toBe(1);
  });

  it('does not leave the story', () => {
    expect(storyStep(0, -1, 5)).toBeNull();
    expect(storyStep(4, 1, 5)).toBeNull();
  });
});

describe('swipeStep', () => {
  it('goes forward on a swipe left and back on a swipe right', () => {
    expect(swipeStep(-120, 10)).toBe(1);
    expect(swipeStep(120, -10)).toBe(-1);
  });

  it('ignores short or mostly vertical drags', () => {
    expect(swipeStep(-20, 0)).toBe(0);
    expect(swipeStep(-80, 90)).toBe(0);
    expect(swipeStep(0, 0)).toBe(0);
  });
});
