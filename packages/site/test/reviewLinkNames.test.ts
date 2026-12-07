import { describe, expect, it } from 'vitest';
import { reviewLinkNames } from '../src/reviewLinkNames.js';

describe('reviewLinkNames', () => {
  it('lists the file names of the wikilinks, without folders, extensions or aliases, once each', () => {
    expect(
      reviewLinkNames(
        'See [[Dune]], [[Notes/Arrival.md|that]] and [[Dune|again]]; [x](y) is not one.',
      ),
    ).toEqual(['Dune', 'Arrival']);
  });

  it('has none without a review or links', () => {
    expect(reviewLinkNames(null)).toEqual([]);
    expect(reviewLinkNames('plain')).toEqual([]);
  });
});
