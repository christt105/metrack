import { describe, expect, it } from 'vitest';
import {
  estimateBytes,
  formatBytes,
  outputSize,
  scaleChoices,
  sourceScale,
} from '../client/exportScales.js';

describe('sourceScale', () => {
  it('takes the median of the smaller ratio and floors it to 1/150', () => {
    const sizes = [
      { width: 780, height: 1170 },
      { width: 780, height: 1170 },
      { width: 500, height: 750 },
    ];
    expect(sourceScale(sizes)).toBe(2.6);
    expect(sourceScale([{ width: 800, height: 1200 }])).toBe(Math.floor((800 / 300) * 150) / 150);
  });

  it('never goes below 1 and ignores unloaded images', () => {
    expect(sourceScale([{ width: 200, height: 300 }])).toBe(1);
    expect(sourceScale([{ width: 0, height: 0 }])).toBe(1);
    expect(sourceScale([])).toBe(1);
  });

  it('always lands every tile edge on a whole pixel', () => {
    for (let width = 300; width < 2000; width += 37) {
      const scale = sourceScale([{ width, height: width * 1.5 }]);
      expect(Number.isInteger(Math.round(scale * 150 * 1e6) / 1e6)).toBe(true);
      expect(Number.isInteger(Math.round(300 * scale * 1e6) / 1e6)).toBe(true);
      expect(Number.isInteger(Math.round(450 * scale * 1e6) / 1e6)).toBe(true);
    }
  });
});

describe('scaleChoices', () => {
  it('offers the original first and only fixed scales below it', () => {
    expect(scaleChoices(2.6).map((choice) => choice.scale)).toEqual([2.6, 2, 1, 0.5]);
    expect(scaleChoices(1).map((choice) => choice.scale)).toEqual([1, 0.5]);
    expect(scaleChoices(2).map((choice) => choice.key)).toEqual(['original', '1', '0.5']);
  });
});

describe('sizes', () => {
  it('computes output pixels and a readable estimate', () => {
    expect(outputSize(2.6, 5, 3)).toEqual({ width: 3900, height: 3510 });
    expect(estimateBytes(1000, 1000, 1)).toBeCloseTo(1_530_000, -3);
    expect(estimateBytes(1000, 1000, 0.5)).toBeGreaterThan(estimateBytes(1000, 1000, 2));
    expect(formatBytes(12_300_000)).toBe('12 MB');
    expect(formatBytes(1_250_000)).toBe('1.3 MB');
    expect(formatBytes(850_000)).toBe('850 KB');
  });
});
