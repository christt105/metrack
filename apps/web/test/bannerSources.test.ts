import { describe, expect, it } from 'vitest';
import { bannerSources } from '../src/logic/bannerSources';

describe('bannerSources', () => {
  it('offers the two TMDB sizes', () => {
    const sources = bannerSources('https://image.tmdb.org/t/p/original/a.jpg');
    expect(sources.src).toBe('https://image.tmdb.org/t/p/w1280/a.jpg');
    expect(sources.srcset).toBe(
      'https://image.tmdb.org/t/p/w780/a.jpg 780w, https://image.tmdb.org/t/p/w1280/a.jpg 1280w',
    );
  });

  it('offers the stored variants of an own image', () => {
    const own = `/api/images/${'cd'.repeat(32)}`;
    expect(bannerSources(own)).toEqual({
      src: `${own}?w=1280`,
      srcset: `${own}?w=780 780w, ${own}?w=1280 1280w`,
    });
  });

  it('keeps an address that is not a stored image as it is, without a srcset', () => {
    expect(bannerSources('/api/images/abc')).toEqual({ src: '/api/images/abc', srcset: undefined });
  });
});
