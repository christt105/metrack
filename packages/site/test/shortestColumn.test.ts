import { describe, expect, it } from 'vitest';
import { shortestColumn } from '../client/shortestColumn.js';

describe('shortestColumn', () => {
  it('picks the shortest column', () => {
    expect(shortestColumn([300, 120, 200])).toBe(1);
  });

  it('picks the first one on a tie, so reading order runs left to right', () => {
    expect(shortestColumn([0, 0, 0])).toBe(0);
    expect(shortestColumn([5, 2, 2])).toBe(1);
  });

  it('fills columns in turn', () => {
    const heights = [0, 0, 0];
    const placed: number[] = [];
    for (const h of [100, 100, 100, 50, 80]) {
      const at = shortestColumn(heights);
      placed.push(at);
      heights[at]! += h;
    }
    expect(placed).toEqual([0, 1, 2, 0, 1]);
  });
});
