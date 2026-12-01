import { describe, expect, it } from 'vitest';
import { imageSrc } from '../src/imageSrc.js';
import { HASH_A } from './support.js';

describe('imageSrc', () => {
  it('points a stored image at the public variant of the display width', () => {
    const ref = `/api/images/${HASH_A}`;
    expect(imageSrc(ref, 'ana', 'thumb')).toBe(`/u/ana/images/${HASH_A}?w=342`);
    expect(imageSrc(ref, 'ana', 'cover')).toBe(`/u/ana/images/${HASH_A}?w=780`);
    expect(imageSrc(ref, 'ana', 'banner', 'https://x.test')).toBe(
      `https://x.test/u/ana/images/${HASH_A}?w=1280`,
    );
  });

  it('keeps linked provider images at their own sizes and drops anything else', () => {
    expect(imageSrc('https://image.tmdb.org/t/p/original/a.jpg', 'ana', 'thumb')).toBe(
      'https://image.tmdb.org/t/p/w342/a.jpg',
    );
    expect(imageSrc(null, 'ana', 'thumb')).toBeNull();
    expect(imageSrc('/api/images/short', 'ana', 'thumb')).toBeNull();
  });
});
