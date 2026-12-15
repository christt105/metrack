import { describe, expect, it } from 'vitest';
import { entryPath } from '@metrack/site';
import type { SeriesDetail } from '@metrack/domain';
import type { AnyDetail } from '../src/api/AnyDetail';
import { isDetailPublished } from '../src/logic/isDetailPublished';
import { publicEntryUrl } from '../src/logic/publicEntryUrl';
import { publicHandle } from '../src/logic/publicHandle';

const detail = (patch: object) =>
  ({ id: 1, pendingReview: false, ...patch }) as unknown as AnyDetail;
const series = (seasons: object[]) => ({ id: 7, seasons }) as unknown as SeriesDetail;

describe('publicEntryUrl', () => {
  it('ends with the path the public site serves the item at', () => {
    expect(publicEntryUrl('https://m.example', 'ana', 'movies', 4)).toBe(
      `https://m.example${entryPath('ana', 'movie', 4)}`,
    );
    expect(publicEntryUrl('https://m.example', 'ana', 'games', 9)).toBe(
      `https://m.example${entryPath('ana', 'videogame', 9)}`,
    );
    expect(publicEntryUrl('https://m.example', 'ana', 'seasons', 70)).toBe(
      'https://m.example/u/ana/season/70',
    );
  });
});

describe('publicHandle', () => {
  const page = { handle: 'ana', enabled: true } as never;
  it('is the handle only while the page is on and has one', () => {
    expect(publicHandle(page)).toBe('ana');
    expect(publicHandle({ ...(page as object), enabled: false } as never)).toBeNull();
    expect(publicHandle({ ...(page as object), handle: null } as never)).toBeNull();
    expect(publicHandle(null)).toBeNull();
  });
});

describe('isDetailPublished', () => {
  it('hides a movie, game or book pending review', () => {
    expect(isDetailPublished('movies', detail({}), null)).toBe(true);
    expect(isDetailPublished('games', detail({ pendingReview: true }), null)).toBe(false);
    expect(isDetailPublished('books', detail({ pendingReview: true }), null)).toBe(false);
  });

  it('hides a series whose seasons are all pending review', () => {
    const shown = series([
      { id: 70, pendingReview: true },
      { id: 71, pendingReview: false },
    ]);
    expect(isDetailPublished('series', shown as unknown as AnyDetail, null)).toBe(true);
    expect(isDetailPublished('series', series([]) as unknown as AnyDetail, null)).toBe(true);
    const hidden = series([{ id: 70, pendingReview: true }]);
    expect(isDetailPublished('series', hidden as unknown as AnyDetail, null)).toBe(false);
  });

  it('shows a season only when it is not pending and belongs to the ordering its series follows', () => {
    const parent = series([{ id: 70, pendingReview: false }]);
    expect(isDetailPublished('seasons', detail({ id: 70 }), parent)).toBe(true);
    expect(isDetailPublished('seasons', detail({ id: 70, pendingReview: true }), parent)).toBe(
      false,
    );
    expect(isDetailPublished('seasons', detail({ id: 80 }), parent)).toBe(false);
    expect(isDetailPublished('seasons', detail({ id: 70 }), null)).toBe(false);
  });
});
